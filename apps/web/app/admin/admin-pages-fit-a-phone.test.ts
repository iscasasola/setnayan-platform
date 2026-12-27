/**
 * Admin walk at 390 px, 24 Dec 2026 — what ran off a phone's screen, measured in a browser:
 *   · Suppliers to verify: Reject, Demote and Founders verification each opened a box pinned to the button's RIGHT edge.
 *     On a phone the button is at the left, so the box opened 171 px off the left of the screen: no paper could be
 *     ticked and no reason typed. Below `sm` the box now sits in the page, full width.
 *   · A `grid` with no base column count takes its width from its longest unbroken line, so one long shop name pushed
 *     the whole page wide (504 px on Look up › Shops).
 *   · A search box with `flex-1` in a column shrinks to 17 px tall.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TemplateNums, TemplateRow } from '@/app/_components/template-rows';
import { stripComments } from '@/lib/strip-comments';

// The JSX runtime under `tsx --test` reads a global React.
(globalThis as { React?: typeof React }).React = React;

const src = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));

test('Verify: no decision box is pinned to an edge below sm', () => {
  const page = src('app/admin/verify/page.tsx');
  assert.doesNotMatch(page, /className="absolute (right|left)-0/);
  assert.equal((page.match(/mt-2 w-full space-y-2 sm:absolute sm:right-0/g) ?? []).length, 3);
});

test('Verify and Look up › Shops: a list of cards never takes its width from a long name', () => {
  for (const rel of ['app/admin/verify/page.tsx', 'app/admin/accounts/_surfaces/vendors-surface.tsx', 'app/admin/payment-options/page.tsx']) {
    assert.doesNotMatch(src(rel), /<ul className="grid (?!grid-cols-)/, rel);
  }
});

test('Look up: the search box keeps its height where the form stacks', () => {
  for (const f of ['vendors', 'events']) {
    assert.doesNotMatch(src(`app/admin/accounts/_surfaces/${f}-surface.tsx`), /"input-field flex-1"/, f);
  }
});

test('the page switcher may shorten, so a long page name never widens the page', () => {
  const css = readFileSync(join(process.cwd(), 'app/admin/_components/admin-tab-rows.module.css'), 'utf8');
  assert.match(css, /\.stick :global\(\[data-pinned-pick\]\) \{\s*flex: 0 1 auto;/);
});

test('the reviewer is never shown a decision-log reference', () => {
  assert.doesNotMatch(src('lib/verification-checks.ts'), /DECISION_LOG/);
});

test('money numbers in one frame never print over each other on a phone', () => {
  const html = (value: string) => renderToStaticMarkup(createElement(TemplateNums, { items: [1, 2, 3, 4].map((n) => ({ label: `n${n}`, value })) }));
  assert.match(html('₱5,998.00'), /grid-cols-2/);
  assert.doesNotMatch(html('12'), /grid-cols-2/);
});

test('a stacked row: on a phone the chip and button drop under a name that shows whole', () => {
  const html = renderToStaticMarkup(createElement(TemplateRow, { title: 'Sample Flowers', line: 'Ana', right: 'x', stack: true }));
  assert.match(html, /max-sm:flex-wrap/);
  assert.match(html, /max-sm:basis-full/);
  assert.equal((html.match(/truncate max-sm:whitespace-normal/g) ?? []).length, 2, 'the name or the line is still cut with … on a phone');
  const plain = renderToStaticMarkup(createElement(TemplateRow, { title: 'Sample Flowers', right: 'x' }));
  assert.doesNotMatch(plain, /max-sm:/, 'a row that did not ask for it changed');
});

test('Fees owed and Paid fees: rows with a chip and a button stack on a phone', () => {
  for (const f of ['page.tsx', 'paid-fees-section.tsx']) {
    assert.match(src(`app/admin/booking-fees/${f}`), /data=\{[cr]\.charge_id\}\s+stack\b/, f);
  }
});
