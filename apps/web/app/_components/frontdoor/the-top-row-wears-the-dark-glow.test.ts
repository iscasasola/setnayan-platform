import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '../../../lib/strip-comments';

/**
 * THE TOP ROW WEARS THE DARK GLOW (house standard Part K2, dark standard §3).
 *
 * K2: "In dark, the page is FLAT and the screen's top block carries the tone glow (`--color-band-glow`)". The one
 * shared top row (`.fd-topwrap`, the sticky box `FrontDoorShell` draws on every signed-in screen — held by
 * `one-top-bar.test.ts`) drew flat frosted glass in dark on every page: no glow anywhere at the top.
 *
 * The failure is an ABSENCE — a flat bar looks fine in any one screenshot — so this reads the stylesheet:
 *   1 · in dark, the row's background layers the ONE glow token over its own frosted fill;
 *   2 · the glow is dark only: no rule that can match in light paints the token onto the row;
 *   3 · the row names no colour of its own for the glow (the token is the recipe; each family re-points it);
 *   4 · light keeps the glass: the base row rule still paints `--fd-topglass` alone.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const CSS = stripComments(readFileSync(join(HERE, 'front-door.css'), 'utf8'));
const GLOBALS = stripComments(readFileSync(join(HERE, '..', '..', 'globals.css'), 'utf8'));

/** Every `selector { body }` whose selector names the top row's wrapper. */
function rowRules(): { selector: string; body: string }[] {
  const out: { selector: string; body: string }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(CSS))) {
    const selector = (m[1] ?? '').trim().replace(/\s+/g, ' ');
    if (/\.fd-topwrap(?![\w-])/.test(selector)) out.push({ selector, body: m[2] ?? '' });
  }
  return out;
}

const GLOW = /background(?:-image)?\s*:[^;]*var\(--color-band-glow/;

test('in dark, the top row layers the K2 glow token over its own frosted fill', () => {
  const dark = rowRules().filter((r) => /^html\.dark\s+\.fd\[data-chrome='app'\]\s+\.fd-topwrap$/.test(r.selector));
  assert.equal(dark.length, 1, 'expected exactly one `html.dark .fd[data-chrome=\'app\'] .fd-topwrap` rule');
  assert.match(
    dark[0]?.body ?? '',
    /background\s*:\s*var\(--color-band-glow,\s*none\)\s*,\s*var\(--fd-topglass\)\s*;/,
    'the dark top row must paint `var(--color-band-glow, none), var(--fd-topglass)` — the glow over its own glass',
  );
});

test('the glow is dark only: no rule that can match in light paints it on the top row', () => {
  const leaks = rowRules().filter((r) => GLOW.test(r.body) && !/(^|[\s,])html\.dark\b/.test(r.selector));
  assert.deepEqual(
    leaks.map((r) => r.selector),
    [],
    'a top-row rule outside `html.dark` paints the band glow — light must keep its plain glass',
  );
});

test('the top row names no colour for its glow — the token is the one recipe', () => {
  for (const r of rowRules().filter((x) => GLOW.test(x.body))) {
    assert.doesNotMatch(r.body, /#[0-9a-f]{3,8}\b|rgba?\(|radial-gradient\(/i, `${r.selector} hand-types its glow`);
  }
});

test('light keeps the glass, and the token it reads is still none in light and a glow in dark', () => {
  const base = rowRules().find((r) => /^\.fd\[data-chrome='app'\] \.fd-topwrap$/.test(r.selector) && /position\s*:\s*sticky/.test(r.body));
  assert.ok(base, 'the sticky top-row rule is gone');
  assert.match(base.body, /background\s*:\s*var\(--fd-topglass\)\s*;/, 'the light top row lost its frosted glass');
  assert.match(GLOBALS, /--color-band-glow:\s*none;/, 'light lost its "no glow"');
  assert.match(GLOBALS, /--color-band-glow:\s*radial-gradient\(/, 'dark lost the glow the top row reads');
});
