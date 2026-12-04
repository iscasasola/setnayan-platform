/**
 * /setnayan-ai says what Setnayan AI is, in the house words (audit 4 Dec 2026).
 *
 * The page was live with three faults no other guard could see:
 *   1. "0% supplier commission" — docs/brand.md allows ONE commission line, the exact sentence
 *      "Hosts pay 0% commission." (DECISION_LOG 20 Nov; /pricing and the articles say the same).
 *   2. Weddings only — the title, the hero and the steps sold one event type, though the AI and the
 *      plans that carry it cover every event type.
 *   3. It never said which plans include the AI: Event Pro and Event Ultra, or bought on its own
 *      (DECISION_LOG 2026-11-28; PLAN_RULINGS_2026-11-18 ruling 34; /pricing).
 * Plus a "coming" line about the dormant taste / "couples like you" layers (brand.md claim 9).
 *
 * Read against comment-stripped source: the page's docblock quotes the old words to explain the fix.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { studioDescription } from '@/lib/studio-apps';

const HERE = dirname(fileURLToPath(import.meta.url));
const page = stripComments(readFileSync(join(HERE, 'page.tsx'), 'utf8'));
const RULED = 'Hosts pay 0% commission.';

test('1 · the only commission words are the ruled sentence, word for word', () => {
  assert.ok(page.includes(RULED), `the closing no longer says "${RULED}"`);
  const rest = page.split(RULED).join('');
  assert.doesNotMatch(rest, /\b0\s?%|commission/i, 'a second commission wording is back — only the exact ruled sentence is allowed');
});

test('2 · it sells the AI for every event, not one type', () => {
  const title = /const PAGE_TITLE = '([^']+)'/.exec(page)?.[1];
  assert.ok(title, 'PAGE_TITLE is gone — find it before changing this guard');
  assert.doesNotMatch(title!, /\bwedding/i, `the page title narrows the AI to weddings: ${title}`);
  const hero = /<DoorwayPage\s+title="([^"]+)"/.exec(page)?.[1];
  assert.ok(hero, 'the DoorwayPage hero title is gone');
  assert.doesNotMatch(hero!, /\bwedding/i, `the hero narrows the AI to weddings: ${hero}`);
  assert.doesNotMatch(studioDescription('setnayan-ai'), /\bwedding/i, 'the search description narrows the AI to weddings');
  // The words a person reads (keywords are search terms, where "wedding" is allowed SEO copy).
  const words = page.replace(/keywords: \[[^\]]*\]/, '');
  for (const m of words.matchAll(/[^.'’]*\bwedding\b[^.']*/gi)) {
    assert.match(m[0], /for a wedding|a wedding, /i, `"wedding" is used as if it were the only event: “${m[0].trim()}”`);
  }
});

test('3 · it says which plans carry the AI — Event Pro and Event Ultra, or on its own — and types no price', () => {
  assert.match(page, /comes with Event Pro and Event Ultra/);
  assert.match(page, /on its own/);
  assert.match(page, /Event Plus is for events without suppliers/);
  assert.doesNotMatch(page, /₱|PHP\s?\d|\bpesos?\b/i, 'a price is typed into the page — prices live on /pricing, read from the catalogue');
});

test('4 · nothing coming is advertised (brand.md claim 9)', () => {
  assert.doesNotMatch(page, /\bare coming\b|\bis coming\b|\bcoming soon\b|privacy sign-off/i);
  assert.doesNotMatch(page, /learns? your taste|couples like you/i);
});
