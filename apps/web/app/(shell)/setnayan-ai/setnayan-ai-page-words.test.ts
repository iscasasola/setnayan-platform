/**
 * /setnayan-ai says what Setnayan AI is, in the house words (audit 4 Dec 2026).
 *
 * The page was live with three faults no other guard could see:
 *   1. "0% supplier commission". Since 6 Dec 2026 NO commission line is allowed at all: the owner
 *      retired "Hosts pay 0% commission." ("saying 0% commission for hosts is wrong" — other sites charge
 *      hosts nothing either, and hosts do pay for event plans; specs DECISION_LOG 6 Dec 2026).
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
test('1 · no commission words at all (owner 6 Dec 2026: "never use those lines")', () => {
  assert.doesNotMatch(page, /\b0\s?%|commission/i, 'a commission line is back — the owner retired every one on 6 Dec 2026');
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
