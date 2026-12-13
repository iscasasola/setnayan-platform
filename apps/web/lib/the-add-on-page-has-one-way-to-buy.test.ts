/**
 * 🛒 THE ADD-ON PAGE HAS ONE WAY TO BUY, AND SAYS WHICH PLAN INCLUDES IT (Phase 8, board `layout-lock-card.html`, owner
 * questions 34 and 38, 8 Dec 2026: "One way to buy every host add-on: the button opens Event services, then the pay
 * page" · "When a plan already includes the add-on, say so on the card with one line: “Included in” and the ONE plan").
 *
 *   1. The helpers read the one list (SINGLE_CODES, PACK_HOLDS): each single's code finds it; the ONE plan is the first
 *      pack, in the order sold, that holds it.
 *   2. The add-on page's Get opens Event services with the single ready (web), its own page otherwise; the line names
 *      the plan from the plan list. A host who holds it never sees the page (the ownership forward runs first).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { PACK_HOLDS, PACK_KEYS, SINGLE_CODES, SINGLE_KEYS, firstPackHolding, singleForServiceCode } from '@/lib/event-services';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · each single is found by its code, and its one plan is the first pack that holds it', () => {
  for (const k of SINGLE_KEYS) {
    assert.equal(singleForServiceCode(SINGLE_CODES[k]), k);
    const pack = firstPackHolding(k);
    assert.ok(pack, `${k}: no plan holds it`);
    assert.ok(PACK_HOLDS[pack!].includes(k));
    for (const earlier of PACK_KEYS.slice(0, PACK_KEYS.indexOf(pack!))) {
      assert.ok(!PACK_HOLDS[earlier].includes(k), `${k}: a cheaper plan (${earlier}) holds it — that is the ONE plan`);
    }
  }
  assert.equal(singleForServiceCode('PAPIC_GUEST'), null, 'an add-on Event services does not sell as a single');
  assert.equal(singleForServiceCode(null), null);
});

test('2 · Get opens Event services for a single (web), the plan line reads the plan list, and owners never see it', () => {
  const view = read('app/dashboard/[eventId]/studio/_components/addon-detail-view.tsx');
  assert.match(view, /const buyHref = single && !storeShell \? routes\.dashboard\.eventServices\(eventId, single\) : surfaceHref;/);
  assert.match(view, /href=\{buyHref\}[\s\S]{0,200}Get · /, 'the Get button left the one way to buy');
  assert.match(view, /Included in \{EVENT_PLAN_NAMES\[includedPack\]\}/);
  const page = read('app/dashboard/[eventId]/studio/about/[addon]/page.tsx');
  const owned = page.indexOf('eventSkuActive(await eventEntitlementClient(eventId), eventId, entry.serviceKey)');
  assert.ok(owned > -1 && owned < page.indexOf('<AddOnDetailView'), 'a host who holds it (a plan included) could land on a price');
});
