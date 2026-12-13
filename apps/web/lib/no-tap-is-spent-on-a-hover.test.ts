/**
 * 👆 NO TAP IS SPENT ON A HOVER (owner 9 Dec 2026: "it is on the second click before I see them respond").
 *
 * On a phone a tap also plays the mouse's hover. If that hover makes something APPEAR (a `display` or `visibility`
 * change), iOS Safari treats the tap as a hover: it shows the thing and drops the click, so the control answers on the
 * second tap. On Android the enter fires first and the click right after, so a handler that OPENS on enter is closed
 * again by the click it toggles: the tap looks dead. Found and fixed 9 Dec: Story › Make it yours's photo ✓
 * (`.film:hover .tick`), the notification row's More (`group-hover:inline-flex`), the marketing ⓘ (`onMouseEnter`).
 *
 * Held here, over every component and stylesheet:
 *   1 · a Tailwind `hover:` / `group-hover:` / `peer-hover:` class that SHOWS something (block, flex, grid, visible …)
 *       carries the `[@media(hover:hover)]:` variant;
 *   2 · a stylesheet `:hover` rule that sets `display` (to anything but none) or `visibility: visible` sits inside an
 *       `@media (hover: hover)` block;
 *   3 · an `onMouseEnter` / `onMouseOver` / `onPointerEnter` / `onPointerOver` that opens something (`set…(true)`) asks
 *       `pointerType` first, so only a mouse hovers it open.
 * Exempt: labs (`app/dev/**`, `*.lab.tsx`) and tests.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = process.cwd();
const ROOTS = ['app', 'components', 'lib'];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const files = ROOTS.flatMap((r) => walk(join(WEB, r)))
  .map((p) => relative(WEB, p))
  .filter((p) => !p.startsWith('app/dev/') && !/\.lab\.tsx$/.test(p) && !/\.test\.tsx?$/.test(p));
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

/** Shows something: a display value that is not `hidden`/none, or `visible`. */
const SHOWS = /^!?(?:block|inline-block|inline|flex|inline-flex|grid|inline-grid|table|flow-root|contents|visible)$/;
/** A variant that is the hover itself (`hover`, `group-hover`, `peer-hover`, `group-hover/name`). */
const HOVER_VARIANT = /^(?:group-|peer-)?hover(?:\/[\w-]+)?$/;
/** A variant that limits it to a pointer that can hover: `[@media(hover:hover)]`, `[@media(hover:hover)_and_(pointer:fine)]`. */
const HOVER_MEDIA = /^\[@media\(hover:hover\)[^\]]*\]$/;

/** Split a class token into its variants and utility, never inside `[…]`. */
function parts(token: string): string[] {
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  for (const ch of token) {
    if (ch === '[') depth += 1;
    else if (ch === ']') depth -= 1;
    if (ch === ':' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Pure, so the rule itself is held below: the hover-reveal class tokens in `src` that a finger would trip. */
export function hoverRevealsWithoutHoverMedia(src: string): string[] {
  const out: string[] = [];
  for (const [token] of src.matchAll(/[^\s'"`{}()]*hover[^\s'"`{}]*/g)) {
    const p = parts(token);
    const utility = p[p.length - 1]!;
    const variants = p.slice(0, -1);
    if (!SHOWS.test(utility) || !variants.some((v) => HOVER_VARIANT.test(v))) continue;
    if (variants.some((v) => HOVER_MEDIA.test(v))) continue;
    out.push(token);
  }
  return out;
}

/** The `:hover` rules in a stylesheet that show something and are not inside `@media (hover: hover)`. */
export function cssHoverRevealsOutsideHoverMedia(css: string): string[] {
  const src = stripComments(css);
  const out: string[] = [];
  const stack: string[] = [];
  let prelude = '';
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === '{') {
      stack.push(prelude.trim());
      prelude = '';
    } else if (ch === '}') {
      const sel = stack.pop() ?? '';
      // The declarations of a leaf rule are what was read since its `{` (a nested block resets `prelude`).
      const decl = prelude;
      prelude = '';
      if (!sel.includes(':hover')) continue;
      const shows = /(?:^|[;\s])display\s*:\s*(?!none)[a-z-]+/.test(decl) || /(?:^|[;\s])visibility\s*:\s*visible/.test(decl);
      if (!shows) continue;
      if (stack.some((s) => /@media[^{]*\(\s*(?:any-)?hover\s*:\s*hover\s*\)/.test(s))) continue;
      out.push(sel.replace(/\s+/g, ' '));
    } else {
      prelude += ch;
    }
  }
  return out;
}

/** The enter / over handlers in `src` that open something without asking which pointer it is. */
export function enterOpensForAFinger(src: string): string[] {
  const out: string[] = [];
  const re = /on(?:Mouse|Pointer)(?:Enter|Over)=\{/g;
  for (const m of src.matchAll(re)) {
    // The handler: up to the brace that closes the JSX expression.
    let depth = 1;
    let j = m.index! + m[0].length;
    for (; j < src.length && depth > 0; j += 1) {
      if (src[j] === '{') depth += 1;
      else if (src[j] === '}') depth -= 1;
    }
    const body = src.slice(m.index!, j);
    if (/set\w*(?:Open|Show|Shown|Visible|Expand)\w*\(\s*true\s*\)/i.test(body) && !/pointerType/.test(body)) out.push(body.replace(/\s+/g, ' ').slice(0, 120));
  }
  return out;
}

test('the rules themselves: what a finger trips, and what it does not', () => {
  assert.deepEqual(hoverRevealsWithoutHoverMedia('hidden lg:group-hover:inline-flex'), ['lg:group-hover:inline-flex']);
  assert.deepEqual(hoverRevealsWithoutHoverMedia('hidden group-hover:block invisible hover:visible'), ['group-hover:block', 'hover:visible']);
  assert.deepEqual(hoverRevealsWithoutHoverMedia('hidden lg:[@media(hover:hover)]:group-hover:inline-flex'), []);
  assert.deepEqual(hoverRevealsWithoutHoverMedia('hover:bg-ink/5 hover:text-ink group-hover:opacity-100 hover:hidden'), []);
  assert.deepEqual(cssHoverRevealsOutsideHoverMedia('.a:hover .b { display: grid; }'), ['.a:hover .b']);
  assert.deepEqual(cssHoverRevealsOutsideHoverMedia('@media (hover: hover) { .a:hover .b { display: grid; } }'), []);
  assert.deepEqual(cssHoverRevealsOutsideHoverMedia('.a:hover { color: red; } @media (pointer: coarse) { .a:hover .b { display: none !important; } }'), []);
  assert.deepEqual(cssHoverRevealsOutsideHoverMedia('.a:hover .b { visibility: visible; }'), ['.a:hover .b']);
  assert.equal(enterOpensForAFinger('onMouseEnter={() => setOpen(true)}').length, 1);
  assert.equal(enterOpensForAFinger("onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true); }}").length, 0);
  assert.equal(enterOpensForAFinger('onMouseEnter={() => setHover(n)}').length, 0);
});

test('1 · no Tailwind hover class shows something to a finger', () => {
  const bad = files
    .filter((f) => /\.(tsx|ts)$/.test(f))
    .flatMap((f) => hoverRevealsWithoutHoverMedia(read(f)).map((t) => `${f}: ${t}`));
  assert.deepEqual(bad, [], 'a hover-only reveal spends the first tap on a phone — add [@media(hover:hover)]:');
});

test('2 · no stylesheet :hover shows something outside @media (hover: hover)', () => {
  const bad = files.filter((f) => f.endsWith('.css')).flatMap((f) => cssHoverRevealsOutsideHoverMedia(read(f)).map((s) => `${f}: ${s}`));
  assert.deepEqual(bad, [], 'wrap the :hover reveal in @media (hover: hover)');
});

test('3 · no enter handler opens something for a finger', () => {
  const bad = files.filter((f) => f.endsWith('.tsx')).flatMap((f) => enterOpensForAFinger(read(f)).map((b) => `${f}: ${b}`));
  assert.deepEqual(bad, [], "ask e.pointerType === 'mouse' before opening on enter");
});
