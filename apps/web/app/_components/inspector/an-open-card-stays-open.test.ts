/**
 * 🪪 A CARD THAT IS OPEN STAYS OPEN when the page behind it is drawn again (the whole-event walk, 30 Dec 2026: the Seat row
 * opened, and 0.2 s later a second copy of the card stood in its place with every row shut). The walk proves it on a phone
 * ("The couple moves them to another table from their card"); this holds the wiring that does it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const SRC = stripComments(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'inspector-column.tsx'), 'utf8'));
const from = SRC.indexOf('const heldRef = useRef(held);');
const EFFECT = SRC.slice(from, SRC.indexOf('}, [inspector, inspectorId, hasSelection]);', from));

test('a page drawn again re-reads the open card into itself; it is not swapped for the page’s copy', () => {
  assert.ok(from > 0 && EFFECT.length > 100, 'the re-read is gone from InspectorLayout');
  assert.match(EFFECT, /cur\.load\(\)\.then\(/, 'the open card’s facts are not read again after a save');
  assert.match(EFFECT, /\{ \.\.\.now, card, reason: null \}/, 'the fresh facts must land in the same held card');
  const drops = [...EFFECT.matchAll(/setHeld\(null\)/g)].length;
  assert.equal(drops, 1, 'the open card is dropped somewhere else than the one place the page speaks');
  assert.match(EFFECT, /if \(speaks\.current \|\| cur\.card === null\) \{\s*setHeld\(null\);/, 'the page’s copy takes over only when it has something to say, or ours has not arrived');
});

test('a read that fails falls back to the page’s own card, and only one runs at a time', () => {
  assert.match(EFFECT, /card === null \? null :/);
  assert.match(EFFECT, /got\.ok \? got\.card : null/);
  assert.match(EFFECT, /if \(rereading\.current === cur\.seq\) return;/);
});

test('the card is drawn once: below xl the sheet draws it, and the unseen rail does not', () => {
  assert.match(SRC, /\{isXl \? shown : mobileSheet && measured \? null : serverBody\}/, 'a second, unseen card runs beside the open one');
});

test('the seat map counts as open only while its own row is', () => {
  const web = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const preview = stripComments(readFileSync(join(web, 'app/dashboard/[eventId]/guests/_components/guest-seat-preview.tsx'), 'utf8'));
  assert.match(preview, /const rowOpen = useFoldsOpen\(\);\s*const mapShown = rowOpen && p !== null && p\.ok;/);
  const fold = stripComments(readFileSync(join(web, 'app/_components/fold.tsx'), 'utf8'));
  assert.match(fold, /<FoldsOpen\.Provider value=\{around && open\}>/);
});
