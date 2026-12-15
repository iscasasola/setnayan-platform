/**
 * 🔑 A GUEST'S PERSONAL LINK THAT DID NOT LAND SAYS SO (live, Admin › Problems, Dec 2026: "A link — led to a missing
 * page", 8 times, came back ×3). The row is the server's `passHopMissFault` (`DEAD_END · guest-pass-hop#<rule>`, no
 * page in its trace) — a personal-link visit that did not reach the invitation, never a tapped link to a missing page.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { passHopMissFault, type PassHopMissRule } from '../guest-pass-hop';
import { problemLine } from './problem-line';

const day = { dayCount: 0, dayDate: '2026-12-14', today: '2026-12-15' };
const line = (action: string, page: string | null = null) => problemLine({ ...day, kind: 'DEAD_END', action, label: null, page });

test('a personal-link miss is named, with where it happened', () => {
  assert.equal(
    line('guest-pass-hop#enter:no-key'),
    "A guest's personal link on the guest invitation — did not open their invitation (the link carried no key) · 0 times today",
  );
  assert.equal(
    line('guest-pass-hop#reentry:refused'),
    "A guest's personal link on the event's public page — did not open their invitation (the re-entry code was refused) · 0 times today",
  );
  assert.match(line('guest-pass-hop#reply:door'), /^A guest's personal link on the guest invitation — reached the reply with no pass for this event/);
});

test('every rule the recorder can file has its own words — never "a missing page"', () => {
  const rules: PassHopMissRule[] = ['enter:no-key', 'enter:guest-gone', 'redeem:missing', 'redeem:unknown-token', 'reentry:refused', 'reply:rekey', 'reply:door'];
  for (const rule of rules) {
    const f = passHopMissFault({ rule, steps: ['link'], userAgent: null, held: 'none', carriedCode: false });
    const l = line(f.action);
    assert.doesNotMatch(l, /missing page|^A link/, rule);
    assert.match(l, / on (the guest invitation|the event's public page) — /, rule);
  }
});

test('a tapped link that did lead to a missing page still says so', () => {
  assert.equal(line('not_found /[slug]/venue ← /[slug]', '/[slug]/venue'), "A link to /…/venue on the event's public page — led to a missing page · 0 times today");
});
