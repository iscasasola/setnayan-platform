/**
 * no-has-rule-watches-every-class.test.ts — THE GUEST HUB'S BAR ANSWERS EVERY TAP AT ONCE (13 Dec 2026).
 *
 * The owner, on an iPhone, on the cale-ice Event Hub five days before the wedding: tapping the bottom nav again and
 * again LAGS and JUMPS FRAMES. Measured on the live page (Playwright, iPhone 13, 4× CPU), each switch between Home ·
 * Details · Story was ONE 140–270 ms task, two thirds of it a style recalc of the WHOLE page (1,148 elements) forced
 * inside the tap. The cause was not the bar: it was one rule in globals.css,
 *
 *     .group\/seg:has(> [class~='aria-pressed:bg-sn-accent']) > .sn-pill-thumb
 *
 * An attribute selector on `class` inside `:has()` tells the browser that ANY class change on ANY element may change
 * what its ancestors match, so a class flip anywhere (the bar's lit tab is one) re-checks every ancestor up to <html>
 * and restyles the whole document. Toggling one class on the page: 115–130 ms with the rule, 0–3 ms with the same rule
 * written as a class selector (`:has(> .aria-pressed\:bg-sn-accent)`, which matches the very same faces).
 * Before → after on the live page, 60 taps over Home · Details · Story: long tasks 6 → 0, worst frame 133 → 50 ms.
 *
 * (1) No `:has()` argument, in any stylesheet or CSS string in the app, names the `class` attribute. Name the class.
 * (2) A tab switch on the Event Hub never asks the server: the frame writes the address with the History API and
 *     shows the tab already on the page; the bar's tabs are plain links the frame takes over, never `next/link`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WEB = join(__dirname, '..');
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(css|tsx?)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** Every `:has(…)` argument in a text, balanced on its brackets. */
export function hasArguments(src: string): string[] {
  const out: string[] = [];
  let at = src.indexOf(':has(');
  while (at !== -1) {
    let depth = 0;
    let i = at + ':has'.length;
    for (; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')' && --depth === 0) break;
    }
    out.push(src.slice(at + ':has('.length, i));
    at = src.indexOf(':has(', at + 1);
  }
  return out;
}

/** Does a `:has()` argument watch the `class` attribute (`[class~=…]`, `[class*=…]`, `[class]` …)? */
export const watchesEveryClass = (arg: string) => /\[\s*class\s*(?:[~|^$*]?=|\])/.test(arg);

test('(0) the reader catches the shape that lagged, and lets the class selector through', () => {
  const [lagged] = hasArguments(".group\\/seg:has(> [class~='aria-pressed:bg-sn-accent']) > .sn-pill-thumb {");
  assert.equal(lagged, "> [class~='aria-pressed:bg-sn-accent']");
  assert.ok(watchesEveryClass(lagged!));
  assert.ok(watchesEveryClass('[class*="lg:flex"]') && watchesEveryClass('> [class]'));
  assert.ok(!watchesEveryClass('> .aria-pressed\\:bg-sn-accent'));
  assert.ok(!watchesEveryClass('[data-classes="x"]'), 'a data attribute that merely contains the word is fine');
  // A `[class~=…]` OUTSIDE the `:has()` is a plain match, re-checked only on that element: allowed.
  assert.deepEqual(hasArguments('html:has([data-maker-desk]) [data-maker-sheet][class~="lg:hidden"]'), ['[data-maker-desk]']);
  // Nested: the inner argument is read inside the outer one.
  assert.ok(hasArguments(':has(> a:not(:has([class~="x"])))').some(watchesEveryClass));
});

test('(1) no :has() rule in the app watches every class change', () => {
  const files = [...walk(join(WEB, 'app')), ...walk(join(WEB, 'components')), ...walk(join(WEB, 'lib'))];
  assert.ok(files.length > 500, 'anti-vacuity: the walk found the app');
  const offenders: string[] = [];
  let seen = 0;
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    // `:has(…)` in a stylesheet or a CSS string; Tailwind's `has-[…]` variant compiles to the same `:has(…)`.
    const args = [...hasArguments(src), ...[...src.matchAll(/\bhas-\[((?:[^\]\[]|\[[^\]]*\])*)\]/g)].map((m) => m[1]!)];
    seen += args.length;
    for (const a of args) if (watchesEveryClass(a)) offenders.push(`${relative(WEB, f)}: :has(${a.slice(0, 80)})`);
  }
  assert.ok(seen > 50, `anti-vacuity: only ${seen} :has() arguments were read`);
  assert.deepEqual(offenders, [], 'a :has() argument names the class attribute — every class change on the page then restyles the whole page. Name the class itself (`.x`), or mark the element with a data attribute.');
});

test('(1) the pill thumb under an accent face still finds its faces — by their class', async () => {
  const css = read('app/globals.css');
  assert.match(css, /\.group\\\/seg:has\(> \.aria-pressed\\:bg-sn-accent\) > \.sn-pill-thumb \{/);
  const R = await import('./maker-stage-room');
  for (const face of [R.STAGE_TOOL_BUTTON, R.SP_PHASE]) assert.ok(face.split(/\s+/).includes('aria-pressed:bg-sn-accent'), 'the faces the rule names moved');
});

test('(3) in the iOS app (WKWebView) the Hub’s two fixed bars draw no backdrop blur — they are already 95 % cream', async () => {
  const css = read('app/[slug]/_components/hub-bars-in-app.css');
  assert.match(read('app/[slug]/layout.tsx'), /import '\.\/_components\/hub-bars-in-app\.css';/, 'the Hub no longer loads its in-app bar sheet');
  assert.match(
    css,
    /html\[data-store-shell\] nav\[aria-label='Site sections'\],\s*html\[data-store-shell\] \[data-sticky-top\] \{\s*-webkit-backdrop-filter: none;\s*backdrop-filter: none;\s*\}/,
    'the app’s bars blur what is under them again',
  );
  const S = await import('./store-shell');
  assert.equal(S.STORE_SHELL_HTML_ATTR, 'data-store-shell', 'the app’s mark moved');
  // Anti-vacuity: the bars this names still carry those marks and that 95 % ground.
  const bar = read('app/[slug]/_components/site-menu-bar.tsx');
  assert.match(bar, /aria-label="Site sections"\s+className="fixed inset-x-0 bottom-0 z-30 border-t border-ink\/10 bg-cream\/95 backdrop-blur/);
  assert.match(read('app/[slug]/_components/invitation-shell.tsx'), /<header data-sticky-top className="[^"]*bg-cream\/95[^"]*backdrop-blur/);
});

test('(2) a tab switch on the Event Hub never asks the server — the History API, the tab already on the page', () => {
  const shell = read('app/[slug]/_components/hub/hub-shell.tsx');
  assert.match(shell, /window\.history\.pushState\(/, 'the frame no longer writes the address itself');
  assert.match(shell, /function showTab\(key: string\)[\s\S]*?el\.hidden =/, 'the frame no longer shows the tab already on the page');
  assert.doesNotMatch(shell, /useRouter|router\.(?:push|replace|refresh)|\bfetch\(|redirect\(/, 'a tab switch now goes through the router or the network — every tap would wait for the server');
  const bar = read('app/[slug]/_components/site-menu-bar.tsx');
  assert.doesNotMatch(bar, /from 'next\/link'|useRouter|\bfetch\(/, 'the bar now navigates on its own (next/link prefetches and fetches)');
  assert.match(bar, /<a\s+href=\{slot\.href\}/, 'the bar’s tabs are no longer plain links the frame takes over');
});
