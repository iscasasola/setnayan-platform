/** Somebody who may see the guest list and not change it opens the same card with every control off, and is told so. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { viewerLooksOnly } from '@/lib/event-viewer';

const src = (p: string) => readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/guests', p), 'utf8');

test('only a known delegate without Edit on the guest list looks only', () => {
  const seat = (level: 'view' | 'edit') => ({ isCouple: false, delegatePermissions: { areas: { guest_list: level } } }) as never;
  assert.equal(viewerLooksOnly(seat('view'), 'guest_list'), true);
  assert.equal(viewerLooksOnly(seat('edit'), 'guest_list'), false);
  assert.equal(viewerLooksOnly({ isCouple: true, delegatePermissions: null }, 'guest_list'), false);
  assert.equal(viewerLooksOnly({ isCouple: false, delegatePermissions: null }, 'guest_list'), false, 'a read that did not come');
});

test('the card switches its controls off and says it, on the list and where it opens in place', () => {
  const card = src('_components/guest-card.tsx');
  assert.match(card, /viewOnly \? \(\s*<>\s*<p role="status" data-guest-card-view-only=""/);
  assert.match(card, /<fieldset disabled className="[^"]*">\s*\{card\}\s*<\/fieldset>/);
  assert.match(src('_components/guest-card-read.ts'), /viewerLooksOnly\(v, 'guest_list'\)/);
  assert.match(src('page.tsx'), /viewOnly=\{viewerLooksOnly\(viewer, 'guest_list'\)\}/);
});
