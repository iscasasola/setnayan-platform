/**
 * Walkthrough round 23 (30 Dec 2026): the public shop page (`/v/[slug]`) still said "couples" — to the shop on its
 * own preview, and to every visitor on the saves badge. Owner rule "Say Clients Everywhere" (#9728): the shop's
 * customers are "clients"; the saves badge counts people who saved, so it says "people".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const V = join(__dirname, '..', 'app/v/[slug]');
const read = (p: string) => readFileSync(join(V, p), 'utf8');

test('the shop’s own photo note says clients', () => {
  const s = read('_components/photos-by-service.tsx');
  assert.ok(s.includes('Clients see the {formatCount(view.photos)}'));
  assert.ok(!s.includes('Couples see the'));
});

test('the preview button note says the client’s button', () => {
  const s = read('_components/service-details-sheet.tsx');
  assert.ok(s.includes('This is the client’s button.'));
  assert.ok(!s.includes('the couple’s button'));
});

test('the saves badge counts people', () => {
  const s = read('page.tsx');
  assert.ok(s.includes('`Saved by ${formatCount(favoritesCount)} people on Setnayan.`'));
  assert.ok(!s.includes('couples on Setnayan'));
});
