/**
 * the-press-feels-the-same-everywhere.test.ts — ONE PRESS FEEL, ONE SPEED, ONE SWITCH LOOK — AND THE GUEST'S EVENT
 * HUB LEFT ALONE.
 *
 * Owner, 2026-10-08 (the template gallery; `INTERACTION_RULES.md` § 9): *"the animation when tapped on selector must
 * feel the same on the rest when pressed"* · *"we want the whole app to be adaptive to the same feel"* · *"the only
 * part that does not follow our rules is their customized event hub"* · *"0.7 seconds"* · *"switch is teracota or
 * greyed out"*.
 *
 *   (1) THE PRESS — since 13 Nov 2026 (owner "motion approved", grow-full-screen-fable.html "Touch feel"; it REPLACES
 *       the 8 Oct 0.7 s dip): every button and `.sn-press` card goes IN on touch-down (100 ms ease-out to 0.97, a row
 *       0.985) and springs back on LIFT (280 ms, the house spring); the row's main button also sends a ripple from the
 *       touch point (520 ms). Played by ONE delegated set of document listeners (`app/_components/press-feel.tsx`) —
 *       never one per element — so it composes with any `transition-*` a control carries; the stylesheet's own scale
 *       is off there (the two never double); a second press mechanism is the bug this guards.
 *   (2) THE EXEMPTION — nothing inside the guest shell (`.sn-editorial`, the root `GuestLookScope` puts around every
 *       guest page) is touched: an EXCLUSION, never a list of surfaces.
 *   (3) THE RING — opt-in (`sn-press-ring`), drawn by the same listener as a transient element (no `::after`),
 *       transform and opacity only, never in the guest shell.
 *   (4) THE SPEED — the press, the switch and the ripple read the ONE timing table's tokens (`--sn-m-*`, mirrored by
 *       `lib/motion-table.ts`); `--sn-pill-dur` is still declared once and still paces the pill selector's thumb.
 *   (6) PHASE 5 (8 Dec 2026, piece-button.html) — Tap 100 in on SETTLE, Release 280 back on SPRING, both read from the
 *       table's tokens; no control carries a press transition of its own (the universal 130 ms rule is gone); no
 *       Tailwind `active:scale-*` doubles the listener's dip outside the guest's Event Hub; the shade is not animated.
 *   (5) THE SWITCH — the Maker's four switches wear ONE look (`.sn-switch`): grey off, terracotta on, the knob
 *       landing with the spring. No green, no red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { STUDIO_SWITCH_TRACK } from './studio-skin';

const WEB = join(__dirname, '..');
const raw = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const read = (rel: string) => stripComments(raw(rel));
const css = raw('app/globals.css');
const E = 'app/dashboard/[eventId]/website/editor/_components';
const L = 'app/dashboard/[eventId]/launch/_components';
/** The declarations of the rule whose selector list ENDS with `lastSelector`. */
const rule = (lastSelector: string): string => {
  const at = css.indexOf(`${lastSelector} {`);
  assert.ok(at > 0, `no rule ends with “${lastSelector}”`);
  return css.slice(at, css.indexOf('}', at));
};
const selectorsBefore = (lastSelector: string): string[] => {
  const at = css.indexOf(`${lastSelector} {`);
  const from = css.lastIndexOf('}', at);
  return stripComments(css.slice(from + 1, at + lastSelector.length))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

test('(1) ONE listener plays the press — the dip to .93 and the spring back — on every control the app owns; it composes with any transition', async () => {
  const { PRESS_TARGETS, pressMs } = await import('../app/_components/press-feel');
  // The same seven the stylesheet's universal press names.
  // + `a[href]` (27 Nov 2026, MASTER-PLAN A9): a plain link — the bottom nav, the header icons, the Home tiles — presses too.
  assert.deepEqual(PRESS_TARGETS.split(',').map((x) => x.trim()), ['button', "[role='button']", 'a.button', 'a[href]', '.sn-press', "input[type='submit']", "input[type='button']", 'summary']);
  const src = read('app/_components/press-feel.tsx');
  // ONE delegated set of listeners on the document (down · up · cancel) — never one per element — all taken off again.
  assert.equal((src.match(/document\.addEventListener\(/g) ?? []).length, 3, 'the document listeners are not exactly down · up · cancel');
  assert.equal((src.match(/document\.removeEventListener\(/g) ?? []).length, 3, 'a document listener is never taken off');
  assert.equal((src.match(/(?<!document)\.addEventListener\(/g) ?? []).length, 0, 'a listener on an element (one per control)');
  for (const ev of ['pointerdown', 'pointerup', 'pointercancel']) assert.match(src, new RegExp(`document\\.addEventListener\\('${ev}', on(?:Down|Up), true\\);`), `${ev} is not delegated`);
  assert.doesNotMatch(src, /querySelectorAll\([^)]*\)\.forEach|\.addEventListener\('(?:click|touchstart)/, 'a listener per element, or a second trigger');
  // IN on touch-down — fast, ease-out, held — to 0.97 (a row 0.985); OUT on lift on the house spring; nothing held after.
  assert.match(src, /const to = el\.matches\(ROW_PRESS_TARGETS\) \|\| r\.width >= ROW_PRESS_MIN_WIDTH \? 0\.985 : 0\.97;/, 'a press does not go in to 0.97 (a row, or anything 300 px or wider, 0.985)');
  assert.match(src, /export const ROW_PRESS_MIN_WIDTH = 300;/, 'a wide row presses as hard as a button (piece-button.html: rows 300 px or wider press to 0.985)');
  assert.match(src, /el\.animate\(\[\{ scale: 1 \}, \{ scale: to \}\], \{ duration: token\('--sn-m-tap', 100\), easing: curve\(PRESS_IN_EASE, EASE_SETTLE\), fill: 'forwards' \}\)/);
  assert.match(src, /el\.animate\(\[\{ scale: to \}, \{ scale: 1 \}\], \{ duration: token\('--sn-m-release', 280\), easing: curve\(SPRING, EASE_SPRING_FALLBACK\) \}\);\s*press\.cancel\(\);\s*back\.onfinish = \(\) => back\.cancel\(\);/, 'the release does not spring back, or leaves a transform held');
  // Phase 5 (8 Dec 2026): IN on Settle, BACK on Spring — both READ from the table's tokens (fallback = the table's values).
  assert.match(src, /const PRESS_IN_EASE = '--sn-m-settle';/);
  assert.match(src, /const SPRING = '--sn-m-spring';/);
  // The numbers are the table's tokens, never numbers of its own — and the tokens are the approved table's.
  // 18 Nov (motion standard): the press-in is the standard's Tap. Phase 6 (19 Nov): the alias `--sn-m-press-in` is
  // retired — the press reads `--sn-m-tap` itself, and the old name is gone from the sheet.
  assert.doesNotMatch(css, /--sn-m-press-in/, 'the retired alias --sn-m-press-in is back');
  assert.match(css, /--sn-m-tap:\s*100ms;/);
  assert.match(css, /--sn-m-release:\s*280ms;/);
  assert.match(css, /--sn-m-ripple:\s*520ms;/);
  assert.deepEqual([pressMs('280ms'), pressMs(' 280ms '), pressMs('0.28s'), pressMs('460ms'), pressMs(''), pressMs('none'), pressMs('', 100)], [280, 280, 280, 460, 280, 280, 100]);
  // 💧 The ripple: the main button only, from the real touch point, clipped to its shape, removed when done.
  assert.match(src, /if \(el\.matches\('\[data-main\]'\) && !el\.matches\(ROW_PRESS_TARGETS\)\)/, 'every button ripples (or none does)');
  assert.match(src, /e\.clientX - r\.left - d \/ 2/, 'the ripple does not start at the touch point');
  assert.match(src, /\.onfinish = \(\) => clip\.remove\(\);/, 'a ripple is left in the page');
  // No timer, no dependency: a few hundred bytes in the root layout.
  assert.doesNotMatch(src, /setTimeout|setInterval|requestAnimationFrame|useState|framer-motion/);
  // + the one list of what a scrim is (owner 2026-10-29: a scrim is never dipped) — a string constant, no code.
  assert.deepEqual([...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]), ['react', '@/lib/scrim', '@/lib/motion-table']);
  // Mounted ONCE, in the root layout — and nowhere else.
  const layout = read('app/layout.tsx');
  assert.equal((layout.match(/<PressFeel \/>/g) ?? []).length, 1);
  // THE TWO NEVER DOUBLE: where the listener acts, the stylesheet's own press scale is taken off (the dimming stays).
  const off = rule('summary:active:not(.sn-editorial *)');
  assert.match(off, /\{\s*scale: none;\s*$/, 'the stylesheet still scales a press the listener already plays');
  assert.match(css, /summary:active \{\s*scale: 0\.96;\s*filter: brightness\(0\.97\);\s*\}/, 'the no-script dimming is gone');
  const SEVEN = ['button', "[role='button']", 'a.button', 'a[href]', '.sn-press', "input[type='submit']", "input[type='button']", 'summary'];
  const bare = (x: string) => x.replace(/:not\(\.sn-editorial \*\)/g, '').replace(/:not\(:disabled\)|:not\(\[aria-disabled='true'\]\)|:active/g, '');
  assert.deepEqual(selectorsBefore('summary:active:not(.sn-editorial *)').map(bare), SEVEN, 'a control keeps the stylesheet’s scale AND gets the listener’s');
  // A SECOND PRESS MECHANISM is the bug this replaced: no CSS spring on :active, no `.93` in the stylesheet's press.
  assert.doesNotMatch(css, /:active[^{]*\{[^}]*scale: 0\.93/, 'a second press mechanism (a CSS dip beside the listener)');
  assert.doesNotMatch(css, /:not\(\.sn-editorial \*\) \{\s*transition: scale var\(--sn-pill-dur\)/, 'a second press mechanism (a CSS spring beside the listener)');
});

test('(2) the ONE exemption is the guest’s Event Hub; a disabled control and “reduce motion” get nothing', async () => {
  const { pressable } = await import('../app/_components/press-feel');
  const el = (inGuest: boolean, disabled: boolean) => ({ closest: (sel: string) => (sel === '.sn-editorial' && inGuest ? {} : null), matches: (sel: string) => sel.includes(':disabled') && disabled });
  assert.equal(pressable(el(false, false)), true);
  assert.equal(pressable(el(true, false)), false, 'a guest page’s button wears the app’s press');
  assert.equal(pressable(el(false, true)), false, 'a disabled control presses');
  const src = read('app/_components/press-feel.tsx');
  assert.match(src, /return !el\.closest\('\.sn-editorial'\) && !el\.matches\(SCRIM_SELECTOR\) && !el\.matches\(PRESS_NONE\) && !el\.matches\(':disabled, \[aria-disabled="true"\]'\);/);
  /* A surface that took `role="button"` only for the keyboard keeps its own look (`data-press-none`), here and in the
     stylesheet. */
  const kept = { closest: () => null, matches: (sel: string) => sel === '[data-press-none]' };
  assert.equal(pressable(kept), false, 'a data-press-none surface dips on a tap');
  assert.match(css, /\[role='button'\]\[data-press-none\]:active,\s*button\[data-press-none\]:active \{\s*scale: none;\s*filter: none;/, 'the stylesheet dims a data-press-none surface');
  /* A scrim is not a control: the dip shrank the full-screen dark and bared a frame round the screen (owner
     2026-10-29). Held in full by `lib/one-scrim.test.ts`. */
  const scrim = { closest: () => null, matches: (sel: string) => sel.includes('[data-overlay-backdrop]') };
  assert.equal(pressable(scrim), false, 'the scrim dips on a tap — its edges flash as a frame of the page');
  assert.match(src, /if \(still\.matches \|\| !\(e\.target instanceof Element\)\) return;/, 'the press plays under “reduce motion”');
  assert.match(src, /if \(!hit \|\| !pressable\(hit\)\) return;/);
  // 🚪 A see-through door over a card (Event Home's `.hc-door`) hands the press to the card it covers.
  assert.match(src, /export const DOOR_OVER_CARD = '\.hc-door';/);
  assert.match(src, /const el = hit\.matches\(DOOR_OVER_CARD\) \? \(hit\.parentElement \?\? hit\) : hit;/);
  assert.match(read('app/dashboard/[eventId]/_components/home-tile.tsx'), /const doorClass = 'hc-door';/, 'the Home tile door was renamed — DOOR_OVER_CARD presses nothing');
  // An EXCLUSION, never a list of surfaces — a new screen gets the feel by default.
  assert.doesNotMatch(src, /app-surface|dashboard|admin|vendor/);
  for (const sel of selectorsBefore('summary:active:not(.sn-editorial *)')) assert.ok(sel.endsWith(':not(.sn-editorial *)'), `${sel}: the guest page loses its own press`);
  // What marks a guest page in the DOM: the shell's root, on EVERY guest page (worn or not).
  const scope = read('app/[slug]/_components/guest-look-scope.tsx');
  assert.match(scope, /className=\{worn \? `sn-editorial contents text-ink \$\{fontClassName\}`\.trim\(\) : 'sn-editorial contents'\}/, 'the guest shell no longer wears `sn-editorial` on every page — the exemption has nothing to key on');
  assert.match(read('app/[slug]/layout.tsx'), /<GuestLookScope \{\.\.\.lookScopeProps\(look\)\}>/);
  // The guest page keeps the shipped press, and never wears the app's control look.
  assert.match(css, /\.sn-press:active \{\s*scale: 0\.97;\s*\}/);
  for (const f of ['app/[slug]/_components/rsvp-widget.tsx', 'app/[slug]/_components/arrival-action.tsx', 'app/[slug]/_components/guest-look-scope.tsx']) {
    assert.doesNotMatch(read(f), /sn-switch|sn-press-ring|sn-pill-thumb/, `${f} (the guest’s Event Hub) wears the app’s control look`);
  }
});

test('(3) the ring is opt-in and drawn by the listener — a transient element over the control, transform and opacity only', () => {
  const src = read('app/_components/press-feel.tsx');
  // The pressed control itself, or the part of it that is marked (a card's picture, a switch's track, the ⓘ's dot).
  assert.match(src, /const ringed = el\.matches\('\.sn-press-ring'\) \? el : el\.querySelector<HTMLElement>\('\.sn-press-ring'\);\s*if \(!ringed\) return;/, 'every control grows a ring');
  // Laid over its box, in its own shape, in the terracotta; it never takes a tap; it removes itself.
  assert.match(src, /position:fixed;pointer-events:none;/);
  assert.match(src, /border:2px solid rgb\(var\(--sn-accent\) \/ \.45\);border-radius:\$\{getComputedStyle\(ringed\)\.borderRadius\}/);
  assert.match(src, /\.onfinish = \(\) => ring\.remove\(\);/, 'a ring is left in the page after it fades');
  assert.match(src, /ring\.animate\(\[\{ opacity: 1, transform: 'scale\(1\)' \}, \{ opacity: 0, transform: `scale\(\$\{1 \+ 20 \/ rr\.width\}, \$\{1 \+ 20 \/ rr\.height\}\)` \}\], \{ duration: token\('--sn-m-ripple', 520\), easing: 'ease-out' \}\)/);
  assert.doesNotMatch(src, /boxShadow|box-shadow/, 'the ring animates paint');
  // No `::after` any more — so a control that already draws with ::after can wear it (the ⓘ's halo, a clipped card).
  assert.doesNotMatch(css, /\.sn-press-ring[^{]*::(?:after|before)/, 'the ring is drawn twice (CSS and the listener)');
  assert.doesNotMatch(css, /\.sn-switch::before/);
  // WORN BY the template controls: the dropdown's button, the ⓘ, a style card's picture, a switch's track.
  assert.match(read(`${E}/pick-menu-place.ts`), /return `sn-press sn-press-ring (?:sn-hit )?inline-flex /);
  assert.match(read('app/_components/info-tip.tsx'), /className="sn-press sn-press-ring sn-dot-btn /);
  assert.match(read(`${E}/background-cards.tsx`), /className=\{`sn-phone-card sn-press-ring \$\{/);
  assert.ok(STUDIO_SWITCH_TRACK.split(/\s+/).includes('sn-press-ring'));
});

test('(4) the press family reads the ONE timing table — the switch 260 ms, the press 100 / 280; the pill keeps the family speed', () => {
  assert.equal((css.match(/--sn-pill-dur:/g) ?? []).length, 1, 'the family’s speed is declared more than once');
  // Each timing-table token is declared once.
  for (const t of ['--sn-m-tap', '--sn-m-release', '--sn-m-ripple', '--sn-m-toggle', '--sn-m-settle']) {
    assert.equal((css.match(new RegExp(`${t}:`, 'g')) ?? []).length, 1, `${t} is declared more than once (or not at all)`);
  }
  assert.match(css, /--sn-m-toggle:\s*260ms;/, 'the toggle is not the approved 260 ms');
  // The switch's fill and knob read the table — none carries a number of its own.
  assert.match(rule('.sn-switch'), /transition: background-color var\(--sn-m-toggle\) var\(--sn-m-settle\);/, 'the switch’s fill keeps a speed of its own');
  assert.match(rule('.sn-switch > .sn-switch-knob'), /transition-duration: var\(--sn-m-toggle\);/, 'the knob keeps a speed of its own');
  // The pill selector's thumb is not in the table — it keeps the family speed it had.
  assert.match(rule('.sn-pill-thumb[data-pulse]'), /var\(--sn-pill-dur\)/, 'the pill thumb lost its speed');
});

test('(5) the Maker’s four switches wear ONE look — grey off, terracotta on, the knob landing with the spring', () => {
  const track = rule('.sn-switch');
  assert.match(track, /background-color: rgb\(var\(--color-ink\) \/ 0\.2\);/, 'a switch that is off is not grey');
  const on = rule('.peer:checked ~ .sn-switch');
  assert.match(on, /background-color: rgb\(var\(--sn-accent\)\);/, 'a switch that is on is not the accent');
  assert.deepEqual(selectorsBefore('.peer:checked ~ .sn-switch'), [".sn-switch[data-on='true']", '.peer:checked ~ .sn-switch'], 'a switch can be on another way');
  const knob = rule('.sn-switch > .sn-switch-knob');
  assert.match(knob, /transition-duration: var\(--sn-m-toggle\);\s*transition-timing-function: var\(--sn-pill-spring\);/);
  // The four: each wears the class, none keeps a colour of its own (no green, no red, no second terracotta).
  const OWN = /bg-success-\d+|--sp-ok|bg-emerald|bg-green|bg-red|bg-danger|peer-checked:bg-|aria-checked:bg-/;
  assert.ok(STUDIO_SWITCH_TRACK.split(/\s+/).includes('sn-switch'), 'StudioSwitch');
  assert.doesNotMatch(STUDIO_SWITCH_TRACK, OWN, 'StudioSwitch keeps its own colour');
  assert.doesNotMatch(STUDIO_SWITCH_TRACK, /(?:^|\s)bg-ink\//, 'StudioSwitch keeps its own off colour');
  const panel = read(`${L}/stage-panel/kit.tsx`);
  const panelSwitch = panel.slice(panel.indexOf('export function PanelSwitch'), panel.indexOf('export function Swatch'));
  /* The Stages panel's switch is the app's ONE drawing since 2026-10-09 (`SwitchTrack`, 50 × 30 — which wears
     `.sn-switch` itself, `every-switch-wears-the-one-look` (3)); it draws no track or knob of its own. */
  assert.match(panelSwitch, /className=\{SP_SWITCH\}>\s*<SwitchTrack on=\{on\} \/>\s*<\/button>/, 'PanelSwitch');
  assert.doesNotMatch(panelSwitch, /sn-switch-knob|h-8 w-\[54px\]/, 'PanelSwitch still draws a track of its own');
  assert.doesNotMatch(panelSwitch, OWN, 'PanelSwitch keeps its own colour');
  const details = read(`${L}/maker-details.tsx`);
  const toggle = details.slice(details.indexOf('export function Toggle'), details.indexOf('{note ? <div className="text-xs text-ink/60">'));
  assert.match(toggle, /role="switch"[^>]*className="peer sr-only" \/>\s*<span\s+aria-hidden\s+className="sn-switch sn-press-ring relative h-6 w-11 /, 'Toggle');
  assert.doesNotMatch(toggle, OWN, 'Toggle keeps its own colour');
  const day = read('app/dashboard/[eventId]/schedule/_components/day-ui.tsx');
  const sw = day.slice(day.indexOf('export function Switch('), day.indexOf('export function', day.indexOf('export function Switch(') + 10));
  assert.match(sw, /data-on=\{on\}\s*className="sn-switch sn-press-ring relative h-6 w-10 flex-none rounded-full"/, 'Switch');
  assert.match(sw, /className=\{`sn-switch-knob absolute /);
  assert.doesNotMatch(sw, OWN, 'Switch keeps its own colour');
  // Each is still a switch a screen reader can read, and still its own size.
  for (const [name, src] of [['PanelSwitch', panelSwitch], ['Toggle', toggle], ['Switch', sw]] as const) assert.match(src, /role="switch"/, `${name} is no longer a switch`);
});

test('(6) Phase 5 — ONE press: Tap 100 on Settle in, Release 280 on Spring back; no CSS press transition, no second dip', async () => {
  const src = read('app/_components/press-feel.tsx');
  // The curves are READ, so the real linear() spring plays where the browser has it and the cubic where it has not.
  assert.match(src, /const curve = \(name: string, fallback: string\) => getComputedStyle\(document\.documentElement\)\.getPropertyValue\(name\)\.trim\(\) \|\| fallback;/);
  assert.doesNotMatch(src, /'ease-out', fill|cubic-bezier\(\.34/, 'the press keeps a curve of its own');
  const { EASE_SETTLE, EASE_SPRING_FALLBACK, TAP_MS, RELEASE_MS } = await import('./motion-table');
  assert.deepEqual([TAP_MS, RELEASE_MS, EASE_SETTLE, EASE_SPRING_FALLBACK], [100, 280, 'cubic-bezier(.2,.8,.2,1)', 'cubic-bezier(.34,1.56,.64,1)']);
  const sheet = stripComments(css);
  // 🗑 The universal 130 ms CSS press rule is gone: no raw press timing, no retired curve, no animated shade.
  assert.doesNotMatch(sheet, /transition: scale 0\.13s|filter 0\.13s ease/, 'the universal 130 ms press rule is back');
  // The shade is a state, not a motion: no transition on the controls the listener presses.
  assert.doesNotMatch(sheet, /a\[href\],\s*\.sn-press,\s*input\[type='submit'\],\s*input\[type='button'\],\s*summary \{\s*transition:/, 'every control carries a press transition again');
  // Only the guest's Event Hub keeps a CSS press, and it is timed by the table's tokens.
  const hub = /\.sn-editorial :is\(([^)]*)\) \{\s*transition: ([^;]+);/.exec(sheet);
  assert.ok(hub, 'the guest’s Event Hub lost its own press');
  assert.equal(hub[2], 'scale var(--sn-m-tap) var(--sn-m-settle)', 'the Hub’s press keeps a number of its own');
  // No Tailwind `active:scale-*` beside the listener: it is a transform, so it composes with the listener’s `scale` and
  // the control dips twice. The guest's Event Hub (`app/[slug]`, its renderer `site-stage`, the directions card and the
  // map card's bigger-map button it shows: the listener stands aside inside `.sn-editorial`, so there this class IS the
  // press) and admin keep theirs until their own pass. The Hub's day-row tile (`lib/day-row-tile.ts`) is drawn only
  // inside `.sn-editorial` too; it moved out of the directions file into a plain module (#8907 review 2).
  const { readdirSync, statSync } = await import('node:fs');
  const KEEP = /^(app\/\[slug\]\/|app\/admin\/|app\/_components\/site-stage\/|app\/_components\/get-directions\.tsx$|app\/_components\/map-card-chrome\.tsx$|lib\/day-row-tile\.ts$)/;
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const n of readdirSync(join(WEB, dir))) {
      if (n === 'node_modules' || n.startsWith('.')) continue;
      const rel = `${dir}/${n}`;
      if (statSync(join(WEB, rel)).isDirectory()) walk(rel);
      else if (/\.(css|tsx?)$/.test(n) && !/\.test\.tsx?$/.test(n) && !KEEP.test(rel) && /(?<![\w-])active:scale-/.test(raw(rel))) found.push(rel);
    }
  };
  for (const d of ['app', 'components', 'lib']) walk(d);
  assert.deepEqual(found, [], 'a control dips twice (a Tailwind active:scale-* beside the one press listener)');
});
