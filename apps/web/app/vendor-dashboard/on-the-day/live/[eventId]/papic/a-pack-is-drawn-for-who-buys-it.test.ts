import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from '@/lib/strip-comments';

/** A credit pack is bought by the shop's owner or a Shop Manager: drawn for them, and said to everybody else. */
const at = (p: string) => stripComments(readFileSync(`app/vendor-dashboard/on-the-day/live/[eventId]/${p}`, 'utf8'));

test('the pack’s form is drawn for who may buy it; anybody else reads who does', () => {
  const page = at('papic/page.tsx');
  assert.match(page, /offerPack=\{packsSold && canPutOnPage\}/);
  assert.match(page, /othersBuy=\{packsSold && !canPutOnPage\}/);
  assert.match(page, /canBuyCredits=\{packsSold && canPutOnPage\}/);
  assert.match(at('_components/portfolio-credits-card.tsx'), /\{othersBuy \? \([\s\S]{0,200}The shop’s owner or a Shop Manager buys more\./);
  assert.match(at('papic/portfolio-pack-actions.ts'), /if \(!canManageVendor\(role\)\) \{\s*return err\('Only the shop’s owner or a Shop Manager can buy Papic credits\.'\)/);
});

test('with no credits left, the album names "above" only where a pack is drawn', () => {
  const src = at('_components/portfolio-import-form.tsx');
  assert.match(src, /\{canBuy \? '[^']*buy more above to keep importing\.' : 'Out of Papic credits for this event\.'\}/);
  assert.match(at('_components/portfolio-album-section.tsx'), /canBuy=\{canBuyCredits\}/);
});
