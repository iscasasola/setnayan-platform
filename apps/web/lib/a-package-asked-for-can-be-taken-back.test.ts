/** Beside a package the shop has not answered, the hosts read a step they can take: a change order needs a booking. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ASKED_NOTICE, PACKAGE_PRICE_NOTICE, packageRefusalWords } from './quote-answer-right';

const src = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\s+/g, ' ');

test('booked: a change order. Only asked for: take the package back first. Any other notice: nothing', () => {
  assert.match(packageRefusalWords(PACKAGE_PRICE_NOTICE) ?? '', /change order/);
  const asked = packageRefusalWords(PACKAGE_ASKED_NOTICE) ?? '';
  assert.match(asked, /take the package back first/);
  assert.doesNotMatch(asked, /change order/);
  for (const other of ['quote_expired', null, undefined, '']) assert.equal(packageRefusalWords(other), null);
});

test('the quote and the booked code both ask which of the two it is', () => {
  assert.match(src('app', 'vendor-dashboard', 'proposals', 'actions.ts'), /onlyAsked \? PACKAGE_ASKED_NOTICE : PACKAGE_PRICE_NOTICE/);
  const claim = src('app', 'vendor', 'lock', '[token]', 'actions.ts');
  assert.match(claim, /verdict === 'package_here'.*packageIsOnlyAskedFor\(\{ eventId, vendorProfileId: shop \}\)\)\) backToLock\(token, 'package_asked'\)/);
  assert.match(src('app', 'vendor', 'lock', '[token]', 'page.tsx'), /package_asked: 'You asked this shop to book its package/);
});
