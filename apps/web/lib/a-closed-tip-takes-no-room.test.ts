/**
 * a-closed-tip-takes-no-room.test.ts — 🔒 a CLOSED InfoTip bubble (`.sn-tip`) is laid out at 0 × 0, so it can
 * never widen a phone page; an OPEN one is slid back inside the screen by `<InfoTip>`.
 *
 * Measured 2026-11-10 (Build 5 Lane R, live site, logged out, 320-px window): `/` was 332 px wide and `/pricing`
 * 338 px wide — the whole page scrolled sideways. The cause on both: closed ⓘ bubbles. A closed tip is
 * `visibility: hidden` (it stays in the DOM so `aria-describedby` resolves), and hidden is still LAID OUT — a
 * 288-px bubble hanging from an ⓘ 44 px in ends at 332. Opened, the same bubble cut its last words off-screen.
 *
 * The properties held here:
 *   1. the base `.sn-tip` rule (the closed state) declares `max-width: 0`, `max-height: 0` and `overflow: hidden`;
 *   2. the open rule gives the size back;
 *   3. the size returns AFTER the fade on close (max-width / max-height ride the `visibility` delay), so closing
 *      still fades the whole bubble instead of collapsing it;
 *   4. `<InfoTip>` sets `--sn-tip-nudge` from a 16-px gutter, and the nudge is a MARGIN that moves the box — never a
 *      `translate` (16 Dec, QA for the 18 Dec wedding): a translated nudge only moved the picture, and on a phone the
 *      un-slid box still widened the page — Budget › About Agreed made a 390-px page 487 px wide while open.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const CSS = stripComments(readFileSync(join(__dirname, '..', 'app', 'globals.css'), 'utf8'));
const TIP = stripComments(readFileSync(join(__dirname, '..', 'app', '_components', 'info-tip.tsx'), 'utf8'));

function block(selector: RegExp): string {
  const m = CSS.match(new RegExp(`(^|\\})\\s*${selector.source}\\s*\\{([^}]*)\\}`, 'm'));
  assert.ok(m, `rule ${selector.source} not found in app/globals.css`);
  return m[2] ?? '';
}
const decl = (b: string, prop: string) => b.match(new RegExp(`(^|;|\\s)${prop}\\s*:\\s*([^;]+);`))?.[2]?.trim();

test('a closed .sn-tip is laid out at 0 × 0 and clips', () => {
  const closed = block(/\.sn-tip/);
  assert.equal(decl(closed, 'max-width'), '0', 'closed .sn-tip must be max-width: 0 — a hidden 288-px bubble widens a 320-px page');
  assert.equal(decl(closed, 'max-height'), '0', 'closed .sn-tip must be max-height: 0');
  assert.equal(decl(closed, 'overflow'), 'hidden', 'closed .sn-tip must clip its own text (overflow: hidden)');
});

test('an open .sn-tip gets its size back', () => {
  const open = block(/\.sn-tip\[data-open='true'\]/);
  const mw = decl(open, 'max-width') ?? '';
  assert.ok(/18rem/.test(mw) && /100vw/.test(mw), `open .sn-tip max-width should be min(18rem, 100vw − gutters), got "${mw}"`);
  assert.ok(decl(open, 'max-height') && decl(open, 'max-height') !== '0', 'open .sn-tip must give max-height back');
  assert.equal(decl(open, 'overflow'), 'visible');
});

test('the size returns only after the close fade', () => {
  const t = (decl(block(/\.sn-tip/), 'transition') ?? '').replace(/\s+/g, ' ');
  for (const p of ['max-width', 'max-height']) {
    assert.ok(new RegExp(`${p} 0s linear var\\(--sn-dur-control\\)`).test(t), `${p} must wait out the fade like visibility does — got "${t}"`);
  }
});

test('the open bubble is nudged inside a 16-px gutter', () => {
  const closed = block(/\.sn-tip/);
  const open = block(/\.sn-tip\[data-open='true'\]/);
  assert.ok(/var\(--sn-tip-nudge/.test(decl(closed, 'margin-left') ?? ''), '.sn-tip must move its BOX by the nudge (margin-left: var(--sn-tip-nudge))');
  for (const [name, b] of [['.sn-tip', closed], ["open .sn-tip", open]] as const) {
    assert.ok(!/--sn-tip-nudge/.test(decl(b, 'translate') ?? ''), `${name}: the nudge in translate moves only the picture — the box stays past the edge and a phone page grows`);
  }
  const end = block(/\.sn-tip\[data-align='end'\]/);
  assert.ok(/^0 calc\(-1 \* var\(--sn-tip-nudge/.test(decl(end, 'margin') ?? ''), 'an end-aligned tip (right: …) moves by its right margin — margin-left cannot move it');
  assert.ok(/removeProperty\('--sn-tip-nudge'\)[\s\S]*offsetWidth/.test(TIP), '<InfoTip> must take the old nudge off before it measures (a margin moves offsetLeft)');
  assert.ok(/setProperty\('--sn-tip-nudge'/.test(TIP), '<InfoTip> must set --sn-tip-nudge on open');
  assert.ok(/vw - 16/.test(TIP) && /16 - left/.test(TIP), '<InfoTip> must keep both edges 16 px inside the screen');
});

test('the front page ⓘ takes no room closed and opens in place', () => {
  // 🔁 MOVED (20 Nov): the 4 Nov hero carried an <InfoTip> on its clipped bottom edge, held here to open upward. The
  // 20 Nov front page (prototypes/front_page_home_2026-11-19 v5) has no hero ⓘ; its ⓘ are <details> whose text flows
  // in place under the line (`.fl-what-tip`), so a closed one takes no room and an open one can never be clipped.
  const css = stripComments(readFileSync(join(__dirname, '..', 'app', '_components', 'frontdoor', 'front-door-landing.css'), 'utf8'));
  const tsx = stripComments(readFileSync(join(__dirname, '..', 'app', '_components', 'frontdoor', 'front-door-landing.tsx'), 'utf8'));
  assert.match(tsx, /<details className="fl-what-tip group">/, 'the front page ⓘ is no longer a <details>');
  const sum = css.match(/\.fd \.fl-what-tip summary\s*\{([^}]*)\}/);
  assert.ok(sum, 'the front page ⓘ has no `.fd .fl-what-tip summary` rule');
  assert.match(sum[1] ?? '', /width:\s*44px/, 'the ⓘ press must be 44 px wide');
  assert.match(sum[1] ?? '', /height:\s*44px/, 'the ⓘ press must be 44 px tall');
  assert.doesNotMatch(css, /\.fl-what-tip[^{]*\{[^}]*position:\s*(absolute|fixed)[^}]*\}\s*\.fd \.fl-what-tip p/, 'the open text must flow in place');
});
