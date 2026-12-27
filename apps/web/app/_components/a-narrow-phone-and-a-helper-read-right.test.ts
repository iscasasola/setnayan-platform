/** The review stars fit a 360px phone, and the E-Gifts page speaks to the person reading it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StarRatingInput } from './star-rating-input';
import { PabuyaTrustNote } from './pabuya/pabuya-card-list';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

(globalThis as unknown as { React: unknown }).React = React;

test('the stars go under a long label when the line is too short, and stay 44px', () => {
  const html = renderToStaticMarkup(React.createElement(StarRatingInput, { name: 'r', label: 'A long question about the supplier' }));
  assert.match(html, /^<div class="flex flex-wrap /);
  assert.equal(html.match(/h-11 w-11/g)?.length, 5);
});

test('a reader is told about the hosts’ account, never “your account” or “you add”', () => {
  const says = (audience: 'reader' | 'couple') =>
    renderToStaticMarkup(React.createElement(PabuyaTrustNote, { audience, organizerPossessive: 'the family’s' })).replace(/<[^>]+>/g, '');
  assert.match(says('reader'), /the family’s own account/);
  assert.doesNotMatch(says('reader'), /\byour?\b/i);
  assert.match(says('couple'), /your account/);
});

test('the E-Gifts page picks its words by who may change the ways to give', () => {
  const src = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/pabuya/_components/pabuya-manager.tsx'), 'utf8');
  assert.match(src, /audience=\{readOnlyWhy \? 'reader' : 'couple'\}/);
  assert.match(src, /readOnlyWhy \? 'Nothing for guests to see yet\.'/);
});
