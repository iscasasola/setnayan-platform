/**
 * 🏛 ONE PLAN NAME ON EVERY EVENT HUB LOCK (consolidation audit 6 Dec 2026, § 0 "One editor door"). The whole Event Hub
 * is Event Plus (owner 20 Nov 2026), but the Maker's side pages still said "It's part of Event Pro" under a card that
 * read "Part of Event Plus", and two marks wore "PLUS" beside the word "Pro". Every Hub lock now names the plan from
 * `EVENT_HUB_PLAN` in lib/event-plans.ts; this guard keeps a typed plan word off those surfaces.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EVENT_HUB_PLAN, EVENT_HUB_PLAN_NAME, EVENT_HUB_PLAN_WORD, EVENT_PLAN_NAMES } from './event-plans';
import { PLAN_NAME } from './plan-buy-doors';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const W = 'app/dashboard/[eventId]/website/';
const HUB_LOCKS = [
  `${W}_components/website-pro-lock.tsx`,
  `${W}hero-photo/page.tsx`,
  `${W}our-photos/page.tsx`,
  `${W}site-chrome/page.tsx`,
  `${W}widgets/page.tsx`,
  `${W}editor/_components/editor-shell.tsx`,
  `${W}our-story/_components/love-story-book.tsx`,
];

/** Source without comments — the history in a comment may name any plan. */
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('the whole Event Hub is Event Plus, named once', () => {
  assert.equal(EVENT_HUB_PLAN, 'plus');
  assert.equal(EVENT_HUB_PLAN_NAME, 'Event Plus');
  assert.equal(EVENT_HUB_PLAN_WORD, 'PLUS');
  assert.equal(PLAN_NAME, EVENT_PLAN_NAMES, 'the buy doors keep a second copy of the plan names');
});

test('no Hub lock types a plan word of its own', () => {
  for (const rel of HUB_LOCKS) {
    const src = code(rel);
    assert.doesNotMatch(src, /part of Event (?:Pro|Plus)/i, `${rel} types the plan in a lock's words`);
    assert.doesNotMatch(src, /<PaidMark\b[^>]*\bword="/, `${rel} types the mark's plan word`);
    assert.doesNotMatch(src, /paidMarkLabel\([^)]*'Event (?:Pro|Plus)'\)/, `${rel} types the plan in the mark's label`);
    assert.doesNotMatch(src, /Apply with Event (?:Pro|Plus)/, `${rel} types the plan it asks for at Apply`);
  }
});
