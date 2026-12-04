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

/** The cover kinds a selector names, e.g. `[data-home-cover='image']` → image. */
function coverKinds(s: string): string[] {
  return [...s.matchAll(/\[data-home-cover='(\w+)'\]/g)].map((x) => x[1] ?? '').sort();
}

test('one glow on event Home: the bar yields to exactly the covers that glow there', () => {
  const HOME = stripComments(
    readFileSync(join(HERE, '..', '..', 'dashboard', '[eventId]', '_components', 'today-website.css'), 'utf8'),
  );
  const glowing = new Set<string>();
  for (const m of HOME.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1] ?? '';
    if (/^\s*html\.dark\b/.test(sel) && /\[data-home-first-screen\]/.test(sel) && GLOW.test(m[2] ?? '')) {
      for (const k of coverKinds(sel)) glowing.add(k);
    }
  }
  assert.ok(glowing.size > 0, 'Home\'s dark name strip lost its glow — this guard no longer knows the top block');

  const yields = rowRules().filter((r) => /^html\.dark\b/.test(r.selector) && /\[data-home-first-screen\]/.test(r.selector));
  assert.equal(yields.length, 1, 'expected one dark top-row rule that yields to Home\'s glowing cover');
  const y = yields[0]!;
  assert.doesNotMatch(y.body, /--color-band-glow/, 'on Home the bar must keep plain glass under the glowing cover');
  assert.match(y.body, /background\s*:\s*var\(--fd-topglass\)\s*;/, 'the yielding bar lost its glass');
  assert.deepEqual(
    coverKinds(y.selector),
    [...glowing].sort(),
    'the bar yields to a different set of cover kinds than the ones that glow — two glows, or none',
  );
});

test('one glow on Memories: the bar yields to the Papic card that wears the glow', () => {
  const PAPIC = readFileSync(
    join(HERE, '..', '..', 'dashboard', '[eventId]', '_components', 'papic-home-card.tsx'),
    'utf8',
  );
  // The card still glows, and still carries the marker the bar reads — or this yield points at nothing.
  assert.match(
    PAPIC,
    /\[background-image:var\(--color-band-glow,none\)\][^>]*data-papic-top-glow=""/,
    'the Papic card lost its glow or its `data-papic-top-glow` marker',
  );
  const yields = rowRules().filter(
    (r) => /^html\.dark\b/.test(r.selector) && /:has\(\[data-papic-top-glow\]\)/.test(r.selector),
  );
  assert.equal(yields.length, 1, 'expected one dark top-row rule that yields to the glowing Papic card');
  assert.doesNotMatch(yields[0]!.body, /--color-band-glow/, 'on Memories the bar must keep plain glass');
});

test('light keeps the glass, and the token it reads is still none in light and a glow in dark', () => {
  const base = rowRules().find((r) => /^\.fd\[data-chrome='app'\] \.fd-topwrap$/.test(r.selector) && /position\s*:\s*sticky/.test(r.body));
  assert.ok(base, 'the sticky top-row rule is gone');
  assert.match(base.body, /background\s*:\s*var\(--fd-topglass\)\s*;/, 'the light top row lost its frosted glass');
  assert.match(GLOBALS, /--color-band-glow:\s*none;/, 'light lost its "no glow"');
  assert.match(GLOBALS, /--color-band-glow:\s*radial-gradient\(/, 'dark lost the glow the top row reads');
});
