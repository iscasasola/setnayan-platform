/**
 * SMALL OWNER RULINGS — COPY (DECISION_LOG 2026-08-12 · 2026-09-30 · 2026-07-17).
 *
 *   · "Journal" is retired → "Articles" (2026-08-12: "Remove Journal just name it
 *     Articles"): the public site-nav slot and the social post title prefix.
 *   · Live Studio → "Live Watch" (2026-09-30): the More Services card.
 *   · No "parish" on the Groups empty state (2026-07-17: the group kind taxonomy
 *     is removed; a parish read as a religious-affiliation signal).
 *
 * Sabotage notes (each verified red once): restore label "Journal" · restore
 * the `Journal ·` title prefix · put "parish" back in the Groups blurb · rename
 * the card back to "Live Studio".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { NAV_SLOT_DEFAULTS } from '@/lib/nav-registry-defaults';
import { ADD_ONS } from '@/lib/add-ons-catalog';
import { buildOurServices, type OurServicesInput } from '@/lib/our-services';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const readCode = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('the public site nav never says "Journal"', () => {
  // 🗞✂ 2026-11-16 — the /blog slot ("Articles") left with the blog (owner, DECISION_LOG "THE BLOG AND REAL STORIES
  // ARE RETIRED"); `lib/no-page-links-a-retired-page.test.ts` holds that no slot points there. The retired word
  // still must not come back on any PUBLIC slot (the admin spotlights tool is internal).
  assert.ok(NAV_SLOT_DEFAULTS.some((s) => s.scope === 'public'), 'no public slot at all — this guard is pointed at nothing');
  const wearing = NAV_SLOT_DEFAULTS.filter((s) => s.scope === 'public' && /journal/i.test(s.label));
  assert.deepEqual(wearing.map((s) => s.key), [], 'a public nav label still says Journal');
});

test('the More Services card for the live service reads "Live Watch"', () => {
  const input: OurServicesInput = {
    eventId: 'E',
    catalogue: ADD_ONS,
    owned: { active: new Set(), pending: new Set() },
    prices: new Map(),
    offered: () => true,
    sellableNow: () => true,
    aiSellable: true,
    papicOwnedBy: [],
    refusesPath: () => false,
  };
  const card = buildOurServices(input).find((c) => c.key === 'live-studio');
  assert.ok(card, 'the live service card is gone');
  // Owner d17 (2026-10-02): plain name first, the Setnayan name under it.
  assert.equal(card.name, 'Live stream');
  assert.equal(card.brand, 'Live Watch');
  assert.doesNotMatch(card.brand, /Studio/);
});

test('the Groups empty state does not name a parish', () => {
  // 2026-10-28: the old standalone Groups index forwards to People › Groups (owner: "it did not return to people"), so
  // the Groups empty state is People's — `samahan-people-section.tsx`. Same rule: no parish named.
  const src = readCode('app/dashboard/(account)/people/_components/samahan-people-section.tsx');
  assert.match(src, /No group yet/, 'the empty state moved — this guard is pointed at nothing');
  assert.doesNotMatch(src, /parish/i, 'a parish is named on the Groups screen again');
  // The old index is no page since consolidation Phase 3 (8 Dec 2026), only a row of the one redirect list.
  assert.equal(existsSync(join(WEB, 'app/dashboard/(account)/samahan/page.tsx')), false, 'the old Groups index draws a page again');
});
