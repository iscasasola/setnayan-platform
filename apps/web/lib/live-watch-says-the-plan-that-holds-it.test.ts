/**
 * 🎟 Q38 (Phase 8, owner 8 Dec 2026; decision E6 of 6 Dec): "Event Ultra includes Live Watch … No page says so before
 * purchase. Recommended: Yes, Included in and the ONE plan, read from the catalogue." The add-on page says it since
 * #9044; this holds the Live Watch card to the same reader (`firstPackHolding`), never a typed plan name.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { firstPackHolding, singleForServiceCode } from '@/lib/event-services';

const PAGE = join(process.cwd(), 'app/dashboard/[eventId]/studio/live-studio-control/page.tsx');

test('a plan holds Live Watch, so the card has a plan to name', () => {
  const single = singleForServiceCode('LIVE_STUDIO');
  assert.ok(single, 'LIVE_STUDIO is no longer a single service');
  assert.ok(firstPackHolding(single), 'no plan holds Live Watch: drop the line, do not type one');
});

test('the Live Watch buy names the ONE plan through the shared readers, on the web only', () => {
  const src = readFileSync(PAGE, 'utf8');
  const web = src.slice(src.indexOf("stateCtx.state === 'add' && !storeShell"), src.indexOf('label="Unlock Live Watch"'));
  assert.match(web, /const liveSingle = singleForServiceCode\(LIVE_STUDIO_SKU_CODE\);/);
  assert.match(web, /const includedPack = liveSingle \? firstPackHolding\(liveSingle\) : null;/);
  assert.match(src, /Included in \{EVENT_PLAN_NAMES\[includedPack\]\}/);
  assert.doesNotMatch(src, /Included in Event (Plus|Pro|Ultra)/, 'a plan name is typed');
});
