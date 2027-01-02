import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from '@/lib/strip-comments';

/**
 * 🚪 "Open my shop" always answers. The account's boxes stay mounted and hidden past their own screen, the password is
 * never kept, and a browser refuses a hidden required box without a word: after a reload the last press did nothing.
 */
const door = stripComments(readFileSync('app/open-shop/_components/claim-door.tsx', 'utf8'));
const wizard = stripComments(readFileSync('app/open-shop/_components/open-shop-wizard.tsx', 'utf8'));

test('a reload past the account screen, signed out, comes back on it, with the rest kept', () => {
  assert.match(door, /const pastAccount = !signedIn && !startOnAccount && saved\.screen !== 'invite' && saved\.screen !== 'account';/);
  assert.match(door, /const screen: Screen = pastAccount \? 'account' :/);
  assert.match(door, /setD\(\{ \.\.\.saved, email: saved\.email \?\? record\.inviteEmail \?\? '', screen \}\);/);
});

test('the last press asks the account first and says what is missing where its boxes are', () => {
  const press = door.slice(door.indexOf('<SubmitButton'), door.indexOf('Open my shop\n', door.indexOf('<SubmitButton')));
  assert.match(press, /const err = emailMounted \? accountRefusal\(\) : null;/);
  assert.match(press, /e\.preventDefault\(\);\s*setAcctErr\(err\);\s*go\('account'\);/);
});

test('no browser refuses either door for a box nobody sees', () => {
  // This door holds amount boxes too, so the browser's check stays on: only the hidden boxes stop being required.
  const body = door.slice(door.indexOf('} else if (emailWay) {'), door.indexOf('Privacy Policy', door.indexOf('} else if (emailWay) {')));
  assert.equal(body.match(/required=\{onAccount\}/g)?.length, 3);
  assert.doesNotMatch(body, /\srequired(?!=\{onAccount\})/);
  assert.match(body, /minLength=\{onAccount \? OPEN_SHOP_PASSWORD_MIN : undefined\}/);
  assert.match(door, /\|\| email\?\.validity\.typeMismatch\) return OPEN_SHOP_ERRORS\.contactEmail/);
  assert.match(wizard, /onSubmit=\{submitGate\}[\s\S]{0,700}noValidate/);
});

test('Enter on the account screen is Continue; a taken email sends the last press to its sign-in', () => {
  assert.match(door, /e\.key !== 'Enter'[\s\S]{0,200}primary\?\.onClick\(\);/);
  assert.match(wizard, /if \(taken\) \{\s*e\.preventDefault\(\);[\s\S]{0,140}data-open-shop-taken/);
});
