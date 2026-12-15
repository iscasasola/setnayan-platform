/**
 * GUARD — "NEEDS A LOOK" NEVER FALLS OFF THE MEMORIES TOP ROW (QA walk for the 18 Dec wedding, 15 Dec 2026).
 *
 * The top row is Albums ▾ · Chapter ▾ · the count · "Needs a look N" · ⚙. The count and the button were ONE `<p>`
 * with `truncate`. A button is one unbreakable box in a line, so when the line was too long the browser replaced the
 * WHOLE button with "…": measured in Chromium with the production face (Hanken Grotesk) at 390 px, the cell is 142 px
 * and "64 photos · Needs a look 3" is 152 — the row read "64 photos · …", and the host's one door to the held-back
 * (screened / reported) photos could be neither read nor pressed. Every wedding has a Chapter ▾, so every host on a
 * phone had this.
 *
 * Held here (each sabotaged once and seen red):
 *   1 · the button is never a child of a `truncate` element;
 *   2 · with the button drawn, the cell is a grid whose COUNT track is `minmax(0,auto)` (the count gives way) and
 *       whose other tracks are `auto` (the button keeps its width), and the cell does not carry `min-w-0` — so its
 *       own minimum is the button and the Chapter ▾ yields first;
 *   3 · the count's words still truncate, and the button never wraps.
 *
 * Walked: 320 · 360 · 390 px (touch) and 1280 px, filter off and on, 64 and 404 photos — the button's box is inside
 * the cell every time; at 1280 nothing moves.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = stripComments(readFileSync(join(HERE, 'event-memories-gallery.tsx'), 'utf8'));

/** The opening tag of the element that directly holds `data-memories-needs-look`'s button. */
function parentOpenTagOfButton(): string {
  const at = SRC.indexOf('data-memories-needs-look=""');
  assert.ok(at > 0, 'the "Needs a look" button left the gallery');
  const before = SRC.slice(0, SRC.lastIndexOf('<button', at));
  // Walk back over closed siblings to the nearest still-open tag.
  const tags = [...before.matchAll(/<(\/)?([a-zA-Z][\w.]*)((?:[^<>]|=>)*?)(\/)?>/g)];
  let depth = 0;
  for (let i = tags.length - 1; i >= 0; i--) {
    const [, close, , , selfClose] = tags[i]!;
    if (selfClose) continue;
    if (close) depth++;
    else if (depth === 0) return tags[i]![0];
    else depth--;
  }
  throw new Error('no parent found');
}

test('🔴 the "Needs a look" button is never inside a truncated line', () => {
  const parent = parentOpenTagOfButton();
  assert.match(parent, /data-memories-count=""/, `the button's parent is no longer the count cell: ${parent}`);
  assert.doesNotMatch(parent, /\btruncate\b/, 'the cell that holds the button truncates again — a long count swallows the whole button');
  assert.doesNotMatch(parent, /\bmin-w-0\b/, 'the cell may shrink under its button again (min-w-0)');
});

test('🔴 the count gives way, the button keeps its width', () => {
  const parent = parentOpenTagOfButton();
  assert.match(parent, /\bgrid\b/, 'the cell is not a grid');
  assert.match(parent, /grid-cols-\[minmax\(0,auto\)_auto_auto\]/, 'the count track is not minmax(0,auto) beside two auto tracks');
  const cell = SRC.slice(SRC.indexOf(parent), SRC.indexOf('data-memories-needs-look=""'));
  assert.match(cell, /<span className="truncate" data-memories-count-words="">/, 'the count words no longer truncate on their own');
  const button = SRC.slice(SRC.lastIndexOf('<button', SRC.indexOf('data-memories-needs-look=""')), SRC.indexOf('Needs a look {formatCount(needsCount)}'));
  assert.match(button, /whitespace-nowrap/, 'the button may wrap onto two lines');
  assert.match(button, /aria-pressed=\{needsLook\}/, 'the filter no longer says whether it is on');
});

test('with no button to keep, the count is the one truncated, centred line it always was', () => {
  assert.match(SRC, /<p className="min-w-0 flex-1 truncate text-center text-\[13px\] text-ink\/60" data-memories-count="">/);
});
