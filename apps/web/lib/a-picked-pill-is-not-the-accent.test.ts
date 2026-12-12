/**
 * a-picked-pill-is-not-the-accent.test.ts — A PICKED SEGMENT OR TAB IS A WHITE THUMB, NEVER THE ACCENT FILL.
 *
 * Owner, 10 Dec 2026 (DECISION_LOG "ONE ORANGE PER SCREEN"), verbatim: *"too many similar colored buttons. hard to
 * differenatiate from each other."* The ruling:
 *   · a terracotta (accent) FILL is the ONE main button on a screen and nothing else;
 *   · a picked segment or tab = a WHITE thumb with the first ink in semibold, on the grey track;
 *   · lit chips and a picked calendar day KEEP the accent.
 *
 * Held here:
 *   (1) the pill selector's picked look (`PILL_PICKED_CLASS`), a picked choice (`pillSegClass(true)`) and the thumb
 *       (`PILL_THUMB_CLASS`) carry no accent fill and write no colour: the card surface in light, the surface one step
 *       above the frame in dark, `text-ink`, semibold, a small lift — on the house grey track;
 *   (2) RENDERED: a `PillSelector` with a picked button, a picked link and a picked icon draws no accent anywhere;
 *   (3) the first ink on that thumb reads at 4.5:1 or more, light and dark, computed from the numbers in `globals.css`;
 *   (4) the accent is NOT taken from what keeps it: lit chips, a picked calendar day and the ticker's pill still wear
 *       `PILL_ON_CLASS`, which is still the accent;
 *   (5) the Maker's hand-drawn faces that still paint their own accent (`lib/maker-stage-room.ts`, off limits to this
 *       change) keep an accent thumb, so their words never sit on white.
 *
 * 🛡 Mutation-checked: putting `PILL_ON_CLASS` back in `pillSegClass`, or `bg-sn-accent` back in the thumb, turns (1)
 * and (2) red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';

import { stripComments } from './strip-comments';

(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(__dirname, '..');
const raw = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const read = (rel: string) => stripComments(raw(rel));
const has = (classes: string, c: string) => classes.split(/\s+/).includes(c);
/** Any accent class (fill, words, ring, border), with or without a variant in front. */
const ACCENT = /(?:^|[\s:])(?:bg|text|ring|border)-sn-(?:on-)?accent\b/;
/** A colour written by hand instead of a token. */
const WRITTEN = /#[0-9a-fA-F]{3,8}\b|\brgb\(|\bbg-white\b|\btext-white\b|\b(?:bg|text)-(?:red|orange|amber|stone|neutral|gray|zinc)-\d{2,3}\b/;

test('(1) the picked look, a picked choice and the thumb: white thumb, first ink, semibold, a small lift — no accent, no written colour', async () => {
  const P = await import('../app/_components/pill-selector');
  const T = await import('../app/_components/pill-thumb');
  assert.equal(P.PILL_PICKED_CLASS, 'bg-frame text-ink dark:bg-surface-soft');
  const picked = P.pillSegClass(true);
  const thumb = T.PILL_THUMB_CLASS;
  for (const [what, cls] of [['the picked look', P.PILL_PICKED_CLASS], ['a picked choice', picked], ['the thumb', thumb]] as const) {
    assert.doesNotMatch(cls, ACCENT, `${what} carries the accent: ${cls}`);
    assert.doesNotMatch(cls, WRITTEN, `${what} writes a colour of its own: ${cls}`);
  }
  for (const c of ['bg-frame', 'text-ink', 'dark:bg-surface-soft', 'font-semibold', 'shadow-sm']) assert.ok(has(picked, c), `a picked choice lost ${c}`);
  for (const c of ['bg-frame', 'dark:bg-surface-soft', 'shadow-sm']) assert.ok(has(thumb, c), `the thumb lost ${c}`);
  // It sits on the house grey track; an unpicked choice is grey words with no fill.
  assert.equal(P.PILL_TRACK_GROUND, 'bg-ink/[0.06]');
  assert.ok(!/(?:^|\s)bg-/.test(P.pillSegClass(false)) && !has(P.pillSegClass(false), 'text-ink'), 'an unpicked choice is filled, or is in the first ink');
  // The slide and the first paint are as they were: the picked choice paints itself until the thumb is laid.
  assert.ok(has(picked, 'group-data-[seg-thumb]/seg:bg-transparent') && has(picked, 'group-data-[seg-thumb]/seg:shadow-none'), 'two pills would be drawn');
  for (const c of ['transition-[transform,width,height]', 'duration-sn-pill', 'ease-sn-spring', 'motion-reduce:transition-none']) assert.ok(has(thumb, c), `the thumb lost ${c}`);
  // The source of both reads the one look — never a second spelling of it.
  assert.match(read('app/_components/pill-selector.tsx'), /on \? `\$\{PILL_PICKED_CLASS\} shadow-sm /);
  assert.match(read('app/_components/pill-thumb.tsx'), /rounded-full \$\{PILL_PICKED_CLASS\} opacity-0/);
  assert.doesNotMatch(read('app/_components/pill-selector.tsx').replace(/export \{ PILL_ON_CLASS \};|import \{[^}]*\} from '\.\/pill-classes';/g, ''), /PILL_ON_CLASS/, 'the selector draws with the accent look again');
});

test('(2) rendered: a PillSelector picked as a button, a link or an icon draws no accent at all', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const P = await import('../app/_components/pill-selector');
  const paint = (props: Record<string, unknown>) => renderToStaticMarkup(React.createElement(P.PillSelector as never, props as never));
  const cases = [
    paint({ label: 'Guests view', value: 'seats', options: [{ key: 'list', label: 'Guests' }, { key: 'seats', label: 'Seats' }], onPick: () => {} }),
    paint({ label: 'Plan view', value: '2d', options: [{ key: 'list', label: 'List', href: '/x?v=list' }, { key: '2d', label: '2D', href: '/x?v=2d' }, { key: '3d', label: '3D', href: '/x?v=3d' }] }),
    paint({ label: 'Edit with', value: 'b', icon: true, options: [{ key: 'a', label: 'A', ariaLabel: 'A' }, { key: 'b', label: 'B', ariaLabel: 'B' }] }),
  ];
  for (const html of cases) {
    assert.match(html, /(?:aria-pressed="true"|aria-current="page")/, 'anti-vacuity: nothing is picked');
    assert.match(html, /class="[^"]*\bbg-frame\b[^"]*\btext-ink\b/, 'the picked choice is not the white thumb');
    assert.doesNotMatch(html, ACCENT, 'a pill selector draws the accent');
  }
});

/* ── (3) the first ink reads on the thumb ─────────────────────────────── */

const triple = (block: string, name: string): [number, number, number] => {
  const m = new RegExp(`${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)\\s*;`).exec(block);
  assert.ok(m, `anti-vacuity: ${name} is not three numbers in the block read`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
};
const lum = ([r, g, b]: [number, number, number]) => {
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
const ratio = (a: [number, number, number], b: [number, number, number]) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

test('(3) the first ink reads on the white thumb at 4.5:1 or more — light and dark, from the stylesheet’s own numbers', () => {
  const css = raw('app/globals.css');
  const darkAt = css.indexOf('html.dark {');
  assert.ok(darkAt > 0, 'anti-vacuity: the dark block was not found');
  const light = css.slice(0, darkAt);
  const dark = css.slice(darkAt);
  // `bg-frame` reads `--sn-frame-bg`, which is the raised card in both; `surface-soft` is `--color-raised-2` in dark.
  assert.match(light, /--sn-frame-bg: var\(--color-raised\);/);
  assert.match(dark, /--surface-soft: rgb\(var\(--color-raised-2\)\);/);
  const tw = raw('tailwind.config.ts');
  assert.match(tw, /frame: 'rgb\(var\(--sn-frame-bg\) \/ <alpha-value>\)'/);
  assert.match(tw, /'surface-soft': 'var\(--surface-soft\)'/);
  const lightRatio = ratio(triple(light, '--color-ink'), triple(light, '--color-raised'));
  const darkRatio = ratio(triple(dark, '--color-ink'), triple(dark, '--color-raised-2'));
  assert.ok(lightRatio >= 4.5, `light: the first ink on the white thumb reads ${lightRatio.toFixed(2)}:1`);
  assert.ok(darkRatio >= 4.5, `dark: the first ink on the raised thumb reads ${darkRatio.toFixed(2)}:1`);
});

test('(4) the accent stays where the owner kept it: lit chips, a picked calendar day, the ticker’s pill', async () => {
  const P = await import('../app/_components/pill-selector');
  assert.equal(P.PILL_ON_CLASS, 'bg-sn-accent text-sn-on-accent', 'the accent look itself moved');
  assert.match(read('app/_components/chip-classes.ts'), /export const CHIP_ON_CLASS = `border-sn-accent \$\{PILL_ON_CLASS\}`;/, 'a lit chip lost the accent');
  assert.match(read('app/_components/calendar.tsx'), /`rounded-full \$\{PILL_ON_CLASS\} font-bold`/, 'a picked calendar day lost the accent');
  assert.match(read('app/_components/ticker.tsx'), /rounded-full text-\[15px\] font-semibold \$\{PILL_ON_CLASS\}/, 'the ticker’s pill lost the accent');
});

test('(5) a track whose faces still paint their own accent keeps an accent thumb — their words never sit on white', async () => {
  const R = await import('./maker-stage-room');
  const css = raw('app/globals.css');
  assert.match(css, /\.group\\\/seg:has\(> \[class~='aria-pressed:bg-sn-accent'\]\) > \.sn-pill-thumb \{\s*background-color: rgb\(var\(--sn-accent\)\);\s*\}/, 'the thumb under an accent face is white');
  // Anti-vacuity: the faces the rule is for still say so in the very class the selector matches.
  for (const face of [R.STAGE_TOOL_BUTTON, R.SP_PHASE]) {
    assert.ok(has(face, 'aria-pressed:bg-sn-accent') && has(face, 'aria-pressed:text-sn-on-accent'), 'the Maker’s faces moved: drop the bridge rule with them');
  }
});
