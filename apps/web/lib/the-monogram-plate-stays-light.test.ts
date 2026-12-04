/**
 * THE COUPLE'S LOGO STAYS VISIBLE IN DARK MODE (1 Dec 2026).
 *
 * Seen live at 375 px, dark: the phone ☰ drew an empty band over the event's
 * name. The band was the couple's own logo (`EventMonogram`'s custom-mark
 * branch): its baked near-black ink sat on `bg-cream`, and `html.dark` points
 * `--color-cream` at the page (#121110), so the logo drew dark on dark.
 *
 * Two halves hold the fix:
 *   1. the custom-mark chip asks for the plate paper in dark (`dark:bg-paper-deep`);
 *   2. the app's dark block never re-points `--color-paper-deep`, so that plate
 *      really is light there (a dark plate would hide the logo again).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const MONO = readFileSync(join(root, 'app/_components/event-monogram.tsx'), 'utf8');
const CSS = readFileSync(join(root, 'app/globals.css'), 'utf8');

test('the custom-mark chip keeps a light plate in dark mode', () => {
  const at = MONO.indexOf('if (customSvg) {');
  assert.ok(at >= 0, 'the custom-mark branch moved — re-anchor this test');
  const chip = MONO.slice(at, MONO.indexOf('<CoupleLogo', at));
  assert.match(chip, /\bbg-cream\b/, 'the chip lost its light-mode plate');
  assert.match(
    chip,
    /\bdark:bg-paper-deep\b/,
    'the logo chip has no dark-mode plate: under html.dark bg-cream is the page, so the logo draws dark on dark',
  );
});

test('the app dark block leaves the plate paper light', () => {
  const start = CSS.indexOf('html.dark {');
  assert.ok(start >= 0, 'no `html.dark {` block found');
  let depth = 0;
  let end = start;
  for (let i = CSS.indexOf('{', start); i < CSS.length; i++) {
    if (CSS[i] === '{') depth++;
    else if (CSS[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  const block = CSS.slice(start, end);
  assert.doesNotMatch(
    block,
    /--color-paper-deep\s*:/,
    'html.dark re-points --color-paper-deep — the logo plate would darken with the page',
  );
});
