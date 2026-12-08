/**
 * the-loader-new-look.test.ts — 🖼 THE LOADING SCREEN'S NEW LOOK (owner 2026-12-08, DECISION_LOG "LOADER NEW LOOK").
 *
 * The owner approved one loading screen — the mark draws in, the name, the tagline, a hairline progress bar, the
 * "what is being done" words — and ruled the same day:
 *   1. the tagline is "Plan, share and relive every event" — held as ONE constant (`BRAND_TAGLINE`), never retyped;
 *   2. it shows at app start, on blocking work, and over a page change still waiting after 0.7 s (`COVER_WAIT_MS`) —
 *      everyday page changes keep their skeleton + the top line; never on the guest Event Hub;
 *   3. it REPLACES the Gather / Aurora / Pulse looks and tap-to-pop — no look picker is left.
 * Held here too: the give-up after 12 s (bar leaves, "Couldn't open Setnayan", one Try again), reduced motion (the
 * still version), the honest bar (creeps, never reaches the end before the work is done), the splash mirror (the
 * same face as static HTML, still `pointer-events: none` with its failsafe), and the words holding on the last step.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { BRAND_TAGLINE } from '@/lib/brand-constants';
import { ADMIN_EMAIL_TAGLINE, EMAIL_TAGLINE } from '@/lib/email-template';
import { COVER_WAIT_MS, LOAD_GIVE_UP_MS } from '@/lib/load-rules';
import { DEFAULT_LOADER_CONFIG } from '@/lib/loader-config';
import { SdFace } from '@/components/sd-loader/sd-face';
import { LOADER_STEPS, LOADER_WORDS } from '@/components/sd-loader/loader-steps';

(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(__dirname, '..');
const raw = (p: string) => readFileSync(join(WEB, p), 'utf8');
const code = (p: string) => stripComments(raw(p));
const css = code('app/globals.css');

/** Every plain rule `selector { declarations }` (innermost blocks only). */
const RULES = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
const rule = (selector: string) => RULES.filter((r) => r.selector.split(/\s*,\s*/).includes(selector)).map((r) => r.body).join('\n');
/** Every @keyframes block by name. */
function keyframes(name: string): string {
  const at = css.indexOf(`@keyframes ${name} {`);
  assert.ok(at >= 0, `@keyframes ${name} is gone`);
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  throw new Error(`@keyframes ${name} never closes`);
}

const face = (props: Partial<Parameters<typeof SdFace>[0]> = {}) =>
  renderToStaticMarkup(createElement(SdFace, { markId: 'm', word: 'Opening Setnayan', ...props }));

test('1 · the tagline is the owner’s line, typed once, and the loader and splash read the constant (owner 2026-12-08)', () => {
  assert.equal(BRAND_TAGLINE, 'Plan, share and relive every event', 'owner 2026-12-08: the loader’s tagline, no trailing period');
  // The email lines are built from it, so the line exists once.
  assert.equal(EMAIL_TAGLINE, `Setnayan · ${BRAND_TAGLINE}`);
  assert.equal(ADMIN_EMAIL_TAGLINE, `Setnayan HQ · ${BRAND_TAGLINE}`);
  assert.match(code('lib/email-template.ts'), /`Setnayan · \$\{BRAND_TAGLINE\}`/, 'the email line retyped the tagline instead of reading it');
  // The face draws it from the constant…
  assert.match(code('components/sd-loader/sd-face.tsx'), /import \{ BRAND_TAGLINE \} from '@\/lib\/brand-constants';/);
  assert.match(code('components/sd-loader/sd-face.tsx'), /<p className="sd-tagline">\{BRAND_TAGLINE\}<\/p>/);
  assert.ok(face().includes(`<p class="sd-tagline">${BRAND_TAGLINE}</p>`), 'the loading screen does not show the tagline');
  // …and no loader or splash file types it in.
  for (const f of [
    'components/sd-loader/sd-face.tsx',
    'components/sd-loader/sd-loader.tsx',
    'components/sd-loader/loader-steps.ts',
    'components/sd-loader/loader-overlay.tsx',
    'components/loading-activity.tsx',
    'app/_components/app-init-splash.tsx',
    'app/layout.tsx',
    'app/globals.css',
  ]) {
    assert.ok(!/relive every event/.test(code(f)), `${f} retypes the tagline — import BRAND_TAGLINE (owner 2026-12-08)`);
  }
  // The drawing’s placeholder line is not the loader’s.
  assert.ok(!face().includes('The home of every Filipino celebration'), 'the drawing’s line is on the loader — owner 2026-12-08 chose the email line');
});

test('2 · where it shows: the page-change cover waits COVER_WAIT_MS (0.7 s) and keeps the 1–2 Dec opt-outs; never the guest Event Hub (owner 2026-12-08)', () => {
  assert.equal(COVER_WAIT_MS, 700);
  const veil = code('components/loading-activity.tsx');
  assert.match(veil, /import \{ COVER_WAIT_MS, createLoadGate \} from '@\/lib\/load-rules';/);
  assert.match(veil, /createLoadGate\(\{\s*wait: COVER_WAIT_MS,/, 'the cover over a page change no longer waits 0.7 s');
  assert.match(veil, /if \(window\.location\.pathname\.startsWith\('\/vendor-dashboard'\)\) return;/, 'the supplier console opt-out (1 Dec) is gone');
  assert.match(veil, /if \(eventTabShowsItsGhost\(window\.location\.pathname\)\) return;/, 'the event tabs opt-out (2 Dec) is gone');
  // The guest Event Hub never draws Setnayan's loader (DECISION_LOG 2026-09-27: its loading screen is its own skeleton).
  const hub = join(WEB, 'app/[slug]');
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && /sd-loader|loading-activity|LoadingActivity|SDLoader/.test(stripComments(readFileSync(p, 'utf8')))) {
        hits.push(relative(WEB, p));
      }
    }
  };
  walk(hub);
  assert.deepEqual(hits, [], 'the guest Event Hub draws the Setnayan loading screen');
});

test('3 · one look: the Gather / Aurora / Pulse picker and tap-to-pop are gone everywhere (owner 2026-12-08)', () => {
  const card = code('app/admin/settings/_components/loader-appearance-card.tsx');
  for (const gone of [/loader_variant/, /loader_pop_enabled/, /\b(Gather|Aurora|Pulse)\b/, /[Tt]ap-to-pop/, /\bvariant\b/]) {
    assert.doesNotMatch(card, gone, `the admin card still offers a look or tap-to-pop (${gone}) — owner 2026-12-08: one look`);
  }
  // What stays: the cover strength and the word speed.
  assert.match(card, /name="loader_veil_opacity"/, 'the cover strength slider is gone');
  assert.match(card, /name="loader_step_interval_ms"/, 'the word speed slider is gone');
  // The save writes only those two; the retired columns stay in the table, untouched (no migration).
  const actions = code('app/admin/settings/actions.ts');
  const save = actions.slice(actions.indexOf('export async function saveLoaderAppearance'), actions.indexOf('const PAYMENT_METHODS_PATH'));
  assert.ok(save.length > 0, 'saveLoaderAppearance is gone');
  assert.doesNotMatch(save, /loader_variant|loader_pop_enabled/, 'the save still writes a retired look column');
  assert.doesNotMatch(code('lib/loader-settings.ts'), /loader_variant|loader_pop_enabled/, 'the read still reads a retired look column');
  assert.deepEqual(Object.keys(DEFAULT_LOADER_CONFIG).sort(), ['stepIntervalMs', 'veilOpacity'], 'the loader config carries a look again');
  // No look is drawn: not in the loader, the splash, nor the stylesheet.
  for (const f of ['components/sd-loader/sd-loader.tsx', 'components/sd-loader/sd-face.tsx', 'app/layout.tsx', 'app/globals.css']) {
    const src = code(f);
    for (const gone of [/data-loader-variant/, /\.?sd-(aurora|pulse|orbit|particle|pop-mote|pop-ring|dots|hint|scene|glow-disc)\b/, /popEnabled/]) {
      assert.doesNotMatch(src, gone, `${f} still draws a retired look (${gone})`);
    }
  }
});

test('4 · the give-up: after 12 s with no answer the bar leaves, the words say so, ONE Try again, and the light stops', () => {
  assert.equal(LOAD_GIVE_UP_MS, 12_000);
  assert.equal(LOADER_WORDS.failed, 'Couldn’t open Setnayan');
  assert.equal(LOADER_WORDS.retry, 'Try again');
  const loader = code('components/sd-loader/sd-loader.tsx');
  assert.match(loader, /setTimeout\(\(\) => setFailed\(true\), LOAD_GIVE_UP_MS\)/, 'the loader no longer gives up after LOAD_GIVE_UP_MS');
  assert.match(loader, /failed \? LOADER_WORDS\.failed/, 'the give-up does not say it could not open');
  assert.match(loader, /data-failed=\{\(failed && !done\) \|\| undefined\}/);
  // The face: one main button, only when it failed.
  const failed = face({ failed: true, word: LOADER_WORDS.failed, onRetry: () => undefined });
  assert.equal((failed.match(/<button/g) ?? []).length, 1, 'the give-up offers more (or less) than one button');
  assert.match(failed, /<button type="button" class="button-primary sd-retry">Try again<\/button>/);
  assert.ok(!face().includes('<button'), 'a running loader shows a button');
  // The bar leaves and the light stops.
  assert.match(rule('.sd-loader[data-failed] .sd-track'), /opacity:\s*0/, 'the bar stays up after the give-up');
  assert.match(rule('.sd-loader[data-failed] .sd-glint'), /animation:\s*none/, 'the light keeps crossing the mark after the give-up');
});

test('5 · reduced motion: the still version — no creep, the words fade in 120 ms, the bar moves in steps', () => {
  const reduce = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce) {\n    .sd-fill'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce) {\n    .sd-fill'), 'the loader has no reduced-motion rule for its bar');
  assert.match(reduce.slice(0, 200), /\.sd-fill \{\s*animation: none;\s*transform: scaleX\(0\.3\);/, 'under reduced motion the bar still creeps');
  const loader = code('components/sd-loader/sd-loader.tsx');
  assert.match(loader, /prefers-reduced-motion: reduce[\s\S]{0,200}animate\(\[\{ opacity: 0 \}, \{ opacity: 1 \}\], \{ duration: MOTION_TABLE\.reducedFadeMs/, 'the words no longer change by the 120 ms reduced fade');
  assert.match(code('components/sd-loader/finish-bar.ts'), /prefers-reduced-motion: reduce[\s\S]{0,120}fill\.style\.transform = 'scaleX\(1\)';\s*return;/, 'under reduced motion the bar animates its fill');
});

test('6 · the bar is honest: no percent, it creeps toward and never to the end, and fills only when the work is done', () => {
  const creep = keyframes('sd-creep');
  const to = /to\s*\{\s*transform:\s*scaleX\(([\d.]+)\)/.exec(creep);
  assert.ok(to && Number(to[1]) < 1, 'the creep reaches the end before the work is done');
  assert.match(rule('.sd-fill'), /animation: sd-creep var\(--sn-m-load-give-up\)/, 'the bar no longer creeps over the give-up wait');
  assert.ok(!/\d+\s*%/.test(face().replace(/style="[^"]*"/g, '')), 'the loading screen shows a percent');
  assert.match(code('components/sd-loader/sd-loader.tsx'), /if \(done\) finishBar\(/, 'the bar does not fill on done');
  assert.match(code('app/_components/app-init-splash.tsx'), /finishBar\(el\.querySelector<HTMLElement>\('\.sd-fill'\)\)/, 'the splash bar does not fill when the app is ready');
});

test('7 · the splash is the same face, static, never takes a tap, and keeps its failsafe', () => {
  const layout = code('app/layout.tsx');
  const splash = layout.slice(layout.indexOf('<div id="sn-init-splash"'), layout.indexOf('<AppInitSplash />'));
  assert.match(splash, /<SdFace markId="sd-mark-splash" word=\{LOADER_STEPS\.appStart\[0\]\} \/>/, 'the splash no longer renders the shared face');
  assert.equal(LOADER_STEPS.appStart[0], 'Opening Setnayan');
  assert.doesNotMatch(code('components/sd-loader/sd-face.tsx'), /'use client'|useState|useEffect|useId/, 'the face uses a hook — the static splash cannot render it');
  const boot = rule('html[data-sn-boot] #sn-init-splash');
  assert.match(boot, /pointer-events:\s*none/, 'the splash can take a tap — it could trap the app');
  assert.match(boot, /animation: sn-boot-failsafe /, 'the splash lost its CSS failsafe');
  assert.match(boot, /transition: opacity var\(--sn-m-move\) var\(--sn-m-settle\)/, 'the splash no longer cross-fades out in Move');
});

test('8 · the words hold on the last step (owner 2026-06-05), and "Ready" ends the work', () => {
  const loader = code('components/sd-loader/sd-loader.tsx');
  assert.match(loader, /if \(stepIndex >= stepList\.length - 1\) return;/, 'the words loop again');
  assert.match(loader, /doneLabel = LOADER_WORDS\.ready/);
  assert.equal(LOADER_WORDS.ready, 'Ready');
});

test('9 · motion: house tokens only; transform / opacity, with the one stated exception (the draw-in trace)', () => {
  for (const name of ['sd-in', 'sd-out', 'sd-rise', 'sd-mark-in', 'sd-glint', 'sd-creep']) {
    const props = [...keyframes(name).matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]!);
    assert.deepEqual(props.filter((p) => p !== 'transform' && p !== 'opacity'), [], `@keyframes ${name} animates something other than transform / opacity`);
  }
  assert.deepEqual([...new Set([...keyframes('sd-trace').matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]!))], ['stroke-dashoffset']);
  // Every loader animation reads a motion token, never a raw duration or curve.
  for (const r of RULES.filter((x) => /\.sd-|#sn-init-splash/.test(x.selector))) {
    for (const m of r.body.matchAll(/(?<![\w-])(?:animation|transition)\s*:\s*([^;]+)/g)) {
      const v = m[1]!.replace(/1\.5s/, ''); // the splash failsafe's delay is its documented backstop
      assert.doesNotMatch(v, /(?<![\w.-])\d*\.?\d+m?s\b|cubic-bezier/, `"${r.selector}" uses a raw timing: ${m[1]}`);
    }
  }
});
