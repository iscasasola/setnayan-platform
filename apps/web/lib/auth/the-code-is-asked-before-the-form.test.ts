/**
 * GUARD — a shop is asked for its code BEFORE the "how clients pay you" form opens, so nothing it types is lost; and
 * whoever has no code yet reads what is needed, what happens with a lost phone, and comes back to the same form.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { routes } from '@/lib/routes';
import { safeNext } from '@/lib/safe-next';
import { stripComments } from '@/lib/strip-comments';
import { TWO_STEP_WORDS as W } from './two-step-words';

(globalThis as unknown as { React: unknown }).React = React;
const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const FORM = '/vendor-dashboard/profile?addpay=1#pay';

async function drawn(secondStep: { kind: 'code' | 'setup'; href: string }): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PaySecondStep } = await import('@/app/vendor-dashboard/payment-options/_components/pay-second-step');
  return renderToStaticMarkup(React.createElement(PaySecondStep, secondStep));
}

test('a sign-in that owes its code reads why, and sees no field to lose', async () => {
  const setup = await drawn({ kind: 'setup', href: routes.twoStepSetup(FORM) });
  assert.doesNotMatch(setup, /<input|<form/);
  assert.match(setup, /data-pay-second-step="setup"/);
  assert.match(setup, /the Passwords app you already have/);
  assert.match(setup, /Only one phone\?/);
  assert.match(setup, /Set it up/);
  assert.match(setup, /Not now/);
  const code = await drawn({ kind: 'code', href: routes.loginCode(FORM) });
  assert.doesNotMatch(code, /<input|<form|Only one phone/);
  assert.match(code, /Enter your code/);
});

test('the reason comes before the form, and with the code given the form opens on arrival', () => {
  const add = read('app/vendor-dashboard/payment-options/_components/add-payment-method.tsx');
  assert.ok(add.indexOf('if (secondStep) return <PaySecondStep') > 0 && add.indexOf('if (secondStep) return <PaySecondStep') < add.indexOf('<StayForm'));
  assert.match(add, /useState\(startOpen\)/);
});

test('both doors come back to the open form', () => {
  for (const href of [routes.twoStepSetup(FORM), routes.loginCode(FORM)]) {
    assert.equal(safeNext(new URL(href, 'https://x.test').searchParams.get('next')), FORM);
  }
  const surface = read('app/vendor-dashboard/payment-options/surface.tsx');
  assert.match(surface, new RegExp(FORM.replace(/[?#]/g, '\\$&')));
  assert.match(surface, /twoStepSignInOn\(\) \? secondStepOwed\(await readAssurance\(\)\) : null/);
  const row = read('app/dashboard/(account)/profile/_components/two-step-row.tsx');
  assert.equal(row.split('goBack()').length - 1, 3, 'declared once, used where it was turned on with and without codes');
  assert.match(read('app/login/code/page.tsx'), /setupHref=\{routes\.twoStepSetup\(next\)\}/);
  assert.match(read('app/login/code/code-step-card.tsx'), /next\.startsWith\('\/admin'\) \? null : <ActionButton href=\{next\}/);
});

test('the words name an app a phone already has, and promise only what a lost phone gets', () => {
  assert.match(W.onlyPhone, /message us from your account email/);
  assert.doesNotMatch(W.onlyPhone, /backup code/i, 'the project gives none');
});
