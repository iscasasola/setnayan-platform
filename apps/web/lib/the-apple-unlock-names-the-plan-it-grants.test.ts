/**
 * 🏷 THE APPLE UNLOCK NAMES THE PLAN IT GRANTS (Phase 8, board `layout-lock-card.html`, owner question 39, 8 Dec 2026:
 * "The Apple unlock: the address says Pro, the screen says “Event Plus”. Which name? … Show the name of the plan the
 * purchase really grants, read from the plan list. A person must get the plan the button names.")
 *
 * The App Store product and every word naming it come from ONE plan key: the product is that plan's catalogue code,
 * the name is that plan's entry in the plan list. No plan name is typed on the screen.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { EVENT_PLAN_NAMES, PLAN_PRICE_CODES } from '@/lib/event-plans';

const SCREEN = stripComments(readFileSync(join(__dirname, '..', 'app/_components/iap/apple-pro-screen.tsx'), 'utf8'));

test('the product and the name come from the same plan key', () => {
  const key = /const APPLE_HUB_PLAN = '(plus|pro|ultra)' as const/.exec(SCREEN)?.[1] as keyof typeof PLAN_PRICE_CODES | undefined;
  assert.ok(key, 'the screen no longer names its plan by one key');
  assert.match(SCREEN, /const PRO = iapProductForServiceKey\(PLAN_PRICE_CODES\[APPLE_HUB_PLAN\]\);/, 'the product is not the plan’s own code');
  assert.match(SCREEN, /const PLAN = EVENT_PLAN_NAMES\[APPLE_HUB_PLAN\];/, 'the name is not the plan list’s');
  assert.ok(EVENT_PLAN_NAMES[key].length > 0 && PLAN_PRICE_CODES[key].length > 0);
});

test('no plan name is typed on the screen', () => {
  for (const name of Object.values(EVENT_PLAN_NAMES)) {
    assert.ok(!SCREEN.includes(name), `“${name}” is typed on the Apple screen — read it from the plan list`);
  }
  assert.doesNotMatch(SCREEN, /\b(Plus|Pro|Ultra) changes\b/, 'a short plan word is typed — derive it from the name');
});
