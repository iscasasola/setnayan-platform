/**
 * a-debut-is-not-sold-wedding-parts.test.ts — walkthrough 2026-12-29 (the owner's loop: "continuously build do
 * walkthroughs and fix"): a debut's Event Pro unlock read "One unlock covers all 14: … Save-the-Date video … Photos in
 * your Love Story …" — two parts a debut's page never has (`resolveWeddingOnlyParts`). Now the list, and its count, are
 * the type's own (`websiteProItemsFor`), in the offer and in the lock panel.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOVE_STORY_ITEM, WEBSITE_PRO_ITEMS, websiteProItemsFor } from './website-pro-items';
import { resolveHubProOffer } from './event-hub-pro';
import { resolveWeddingOnlyParts } from './wedding-only-parts';
import { GENERIC_PROFILE } from './event-type-profile';

const NONE = { save_the_date_film: false, love_story: false };

test('a type without the film or a Love Story is not sold them; a wedding, or unread parts, keep every item', () => {
  const debut = websiteProItemsFor(NONE);
  assert.ok(!debut.includes('Save-the-Date video'));
  assert.ok(!debut.includes(LOVE_STORY_ITEM));
  assert.equal(debut.length, WEBSITE_PRO_ITEMS.length - 2);
  assert.deepEqual(websiteProItemsFor(null), WEBSITE_PRO_ITEMS);
  assert.deepEqual(websiteProItemsFor({ save_the_date_film: true, love_story: true }), WEBSITE_PRO_ITEMS);
  // The generic profile (a debut, a birthday…) resolves to neither part.
  assert.deepEqual(websiteProItemsFor(resolveWeddingOnlyParts(GENERIC_PROFILE)), debut);
});

test('the offer lists the type\'s items and counts them', () => {
  const offer = resolveHubProOffer({ channel: 'save_the_date', phase: 'plan', ownsPro: false, weddingOnlyParts: NONE });
  assert.ok(offer);
  assert.equal(offer.chips.length, WEBSITE_PRO_ITEMS.length - 2);
  assert.ok(!offer.chips.some((c) => c.name === 'Save-the-Date video' || c.name === LOVE_STORY_ITEM));
  assert.match(offer.ctaLabel, new RegExp(`${WEBSITE_PRO_ITEMS.length - 2}`));
  const wedding = resolveHubProOffer({ channel: 'save_the_date', phase: 'plan', ownsPro: false });
  assert.equal(wedding?.chips.length, WEBSITE_PRO_ITEMS.length);
});

test('wired: every lock panel and the Hub offer are handed the type\'s parts', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
  assert.match(read('app/dashboard/[eventId]/website/editor/_components/pro-panels.tsx'), /websiteProItemsFor\(weddingOnlyParts\)/);
  assert.match(read('app/dashboard/[eventId]/website/editor/page.tsx'), /weddingOnlyParts=\{resolveWeddingOnlyParts\(profile\)\}/);
  assert.match(read('app/dashboard/[eventId]/details/_components/record-editor.tsx'), /weddingOnlyParts=\{resolveWeddingOnlyParts\(ctx\.profile\)\}/);
  assert.match(read('app/dashboard/[eventId]/launch/page.tsx'), /weddingOnlyParts: await resolveProfileByEvent\(eventId\)\.then\(resolveWeddingOnlyParts\)/);
});
