/**
 * GUARD — THE EVENT'S TABS GO DARK TOGETHER (C4, owner 1 Dec 2026: "Finish each area").
 *
 * Walkthrough 5 found the look flipping from tab to tab: Today, Guests and Memories dark; Suppliers, Chats and Event
 * services light. DARK_MODE_STANDARD_2026-11-20 §3 step 5: a screen joins `DARK_READY` only after a sweep of every white
 * surface on it. This holds that sweep:
 *
 *   1 · Suppliers, Chats and Event services are on the ready-list EXACTLY (`$`): the pages below them (a supplier's own
 *       page, a chat thread, Find's category pages) stay Light until they are walked — nobody meets a half-dark screen;
 *   2 · the folders those three screens draw from type no light-only colour (a hex, `bg-white`/`text-white`/`bg-black`,
 *       or a numbered palette class with no `dark:` pair), except the reasoned lines in `ALLOWED` — each a colour that is
 *       the same in both looks on purpose (white words on a filled pill, a QR code on white, words on a photo);
 *   3 · Suppliers' Find stylesheet keeps its two dark fixes: "✓ Covered" and the inline price error read tokens;
 *   4 · SABOTAGE — each check can fail.
 *
 * Suppliers' Find stylesheet (`shortlist-categories.tsx`) and the legacy accordion (`plan-budget-accordion.tsx`, the
 * BUDGET_BUILD_ENABLED=false fallback) carry their light hexes beside `html.dark` overrides in one CSS string, so a line
 * scan cannot judge them; check 3 holds what this sweep changed there, and the 390 px dark render is the proof.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { DARK_READY, isDarkReady } from '@/lib/appearance';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const EVENT = '0b6a8c1e-3f2d-4c5b-9a7e-1d2c3b4a5f60';

const TABS = ['/dashboard/*/vendors$', '/dashboard/*/messages$', '/dashboard/*/studio/website-pro$'] as const;

/** The folders the three screens draw from (their page, loading, layout and own components). */
const FOLDERS = [
  'app/dashboard/[eventId]/vendors',
  'app/dashboard/[eventId]/vendors/_components',
  'app/dashboard/[eventId]/messages',
  'app/dashboard/[eventId]/messages/_components',
  'app/dashboard/[eventId]/studio/website-pro',
  'app/dashboard/[eventId]/studio/website-pro/_components',
];

/** Files whose colours live in a CSS string with `html.dark` overrides beside them (see the header). */
const CSS_STRING_FILES = new Set([
  'app/dashboard/[eventId]/vendors/_components/shortlist-categories.tsx',
  'app/dashboard/[eventId]/vendors/_components/plan-budget-accordion.tsx',
]);

/** Lines that are the same in both looks on purpose — file → a fragment of the line, and why. */
const ALLOWED: Record<string, string[]> = {
  // white tick words on the filled green "paid" pill
  'app/dashboard/[eventId]/vendors/_components/booked-row.tsx': ["bg-[rgb(var(--color-ok))] text-white'"],
  // the date field is white in Light and cream in Dark (`dark:bg-cream`)
  'app/dashboard/[eventId]/vendors/_components/fact-sheets.tsx': ['bg-white px-4 text-[16px] text-ink dark:bg-cream'],
  // a payment QR code must sit on white to scan
  'app/dashboard/[eventId]/vendors/_components/own-pay-ways.tsx': ['overflow-hidden rounded-lg bg-white ring-1', 'rounded-xl bg-white object-contain'],
  // white count on the filled red badge
  'app/dashboard/[eventId]/vendors/_components/services-takeover.tsx': ['bg-[rgb(var(--color-danger))] px-[5px]'],
  // words over a photo, on its own scrim
  'app/dashboard/[eventId]/vendors/_components/supplier-sheet.tsx': ['bg-black/35'],
};

const PALETTE = /\b(?:bg|text|border|ring|from|to|fill|stroke|divide|outline|via|placeholder)-(?:gray|stone|neutral|zinc|slate|red|green|amber|yellow|blue|emerald|orange|rose|sky|indigo|purple|pink|lime|teal|cyan|violet|fuchsia|black)-\d{2,3}\b/;

/** The light-only colours a source types — each a line that would stay light on the dark page. */
export function lightOnlyColours(source: string): string[] {
  return stripComments(source)
    .split('\n')
    .filter(
      (line) =>
        /#[0-9a-fA-F]{3,8}\b(?![-\w])/.test(line) ||
        /\b(?:bg-white|text-white|bg-black)\b/.test(line) ||
        (PALETTE.test(line) && !/\bdark:/.test(line)),
    )
    .map((line) => line.trim());
}

export function assertTabsAreDarkReady(ready: readonly string[]): void {
  for (const tab of TABS) assert.ok(ready.includes(tab), `${tab} left the dark ready-list (lib/appearance.ts DARK_READY)`);
  for (const path of ['vendors', 'messages', 'studio/website-pro']) {
    assert.equal(isDarkReady(`/dashboard/${EVENT}/${path}`, ready), true, `/${path} is not dark-ready`);
  }
  for (const path of ['vendors/categories', 'vendors/abc123', 'messages/t1', 'studio', 'studio/website-pro/x', 'launch']) {
    assert.equal(isDarkReady(`/dashboard/${EVENT}/${path}`, ready), false, `/${path} went dark unwalked`);
  }
}

function sweptFiles(): string[] {
  return FOLDERS.flatMap((dir) =>
    readdirSync(join(WEB, dir), { withFileTypes: true })
      .filter((d) => d.isFile() && /\.tsx?$/.test(d.name) && !/\.(test|harness)\.tsx?$/.test(d.name))
      .map((d) => `${dir}/${d.name}`),
  ).filter((rel) => !CSS_STRING_FILES.has(rel));
}

export function unexplained(rel: string, source: string): string[] {
  const allowed = ALLOWED[rel] ?? [];
  return lightOnlyColours(source).filter((line) => !allowed.some((frag) => line.includes(frag)));
}

test('1 · Suppliers, Chats and Event services — exactly those — are on the dark ready-list', () => {
  assertTabsAreDarkReady(DARK_READY);
});

test('2 · the files those screens draw type no light-only colour', () => {
  const files = sweptFiles();
  assert.ok(files.length >= 40, `anti-vacuity: only ${files.length} files were read`);
  for (const rel of files) {
    assert.deepEqual(unexplained(rel, readFileSync(join(WEB, rel), 'utf8')), [], `${rel} types a colour that stays light on the dark page`);
  }
  for (const rel of Object.keys(ALLOWED)) assert.ok(files.includes(rel), `ALLOWED names a file the sweep no longer reads: ${rel}`);
});

test('3 · Find keeps its two dark fixes on tokens', () => {
  const src = readFileSync(join(WEB, 'app/dashboard/[eventId]/vendors/_components/shortlist-categories.tsx'), 'utf8');
  assert.match(src, /className="cat-plan" style=\{\{ color: 'rgb\(var\(--color-ok\)\)' \}\}/, '"✓ Covered" lost the ok token');
  assert.match(src, /\.vact-inline-price-err\{[^}]*color:rgb\(var\(--color-danger\)\)\}/, 'the inline price error lost the danger token');
});

test('4 · SABOTAGE — each check can fail', () => {
  assert.throws(() => assertTabsAreDarkReady(DARK_READY.filter((e) => e !== '/dashboard/*/messages$')), /left the dark ready-list/);
  assert.throws(() => assertTabsAreDarkReady([...DARK_READY, '/dashboard/*/vendors']), /went dark unwalked/);
  assert.equal(unexplained('x.tsx', `<div className="bg-white p-4" />`).length, 1);
  assert.equal(unexplained('x.tsx', `<p style={{ color: '#41603b' }} />`).length, 1);
  assert.equal(unexplained('x.tsx', `<p className="text-amber-800" />`).length, 1);
  assert.equal(unexplained('x.tsx', `<p className="text-amber-800 dark:text-[rgb(var(--color-warn))]" />`).length, 0);
  assert.equal(
    unexplained('app/dashboard/[eventId]/vendors/_components/supplier-sheet.tsx', `<span className="bg-black/35 text-white">`).length,
    0,
  );
});
