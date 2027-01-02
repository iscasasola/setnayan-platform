import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PapersWaitLine } from '@/app/vendor-dashboard/_components/papers-wait-line';
import { stripComments } from '@/lib/strip-comments';
import { ownTradeFirst } from '@/lib/service-picker-order';
import { TOUR_ATTR, inertBehind } from '@/lib/popup-behind';

/**
 * A SHOP THAT OPENS FOR THE FIRST TIME GETS THROUGH ITS SET-UP (walk of 1 Jan 2027, 360 px): the tour's buttons answer over
 * a page that opens as a sheet, a map never lies over the bar with Continue, and a page closed over an open row keeps what
 * was typed.
 */
(globalThis as { React?: unknown }).React = React;
const { createElement } = React;
const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

class El {
  children: El[] = [];
  parentElement: El | null = null;
  attrs = new Map<string, string>();
  constructor(readonly tagName: string) {}
  add(...c: El[]) { for (const x of c) { x.parentElement = this; this.children.push(x); } return this; }
  hasAttribute(n: string) { return this.attrs.has(n); }
  getAttribute(n: string) { return this.attrs.get(n) ?? null; }
  setAttribute(n: string, v: string) { this.attrs.set(n, v); }
  removeAttribute(n: string) { this.attrs.delete(n); }
}

test('the guided tour still answers when the page it opened is a sheet', () => {
  const body = new El('BODY');
  const page = new El('DIV');
  const tour = new El('DIV');
  tour.setAttribute(TOUR_ATTR, '');
  const sheet = new El('DIV');
  body.add(page, tour, sheet);
  const undo = inertBehind(sheet, undefined, true);
  assert.equal(page.hasAttribute('inert'), true);
  assert.equal(tour.hasAttribute('inert'), false, 'Next and Skip are dead');
  assert.equal(tour.hasAttribute('aria-hidden'), false);
  undo();
  assert.match(src('app/_components/spotlight-tour.tsx'), new RegExp(`<div ${TOUR_ATTR}=""`), 'the tour no longer carries the mark');
});

test('a map keeps its own layers to itself', () => {
  for (const [file, box] of [
    ['app/open-shop/_components/city-pin.tsx', /relative isolate overflow-hidden rounded-xl border/],
    ['app/vendor-dashboard/shop/_components/editable-row.tsx', /isolate h-\[220px\] w-full overflow-hidden/],
  ] as const) assert.match(src(file), box, file);
});

test('a page closed over an open row saves the row', () => {
  const row = src('app/vendor-dashboard/shop/_components/editable-row.tsx');
  const gone = row.slice(row.indexOf('useLayoutEffect(() => {'));
  assert.match(gone, /^useLayoutEffect\(\(\) => \{[\s\S]*?return \(\) => \{\s*if \(!typed\.current \|\| dropped\.current \|\| !form\.current\) return;/);
  assert.match(gone, /updateVendorProfileField\(null, new FormData\(form\.current\)\)/);
});

test('the red line goes once its box is answered', () => {
  assert.match(src('app/open-shop/_components/open-shop-wizard.tsx'), /getAttribute\('aria-invalid'\) === 'true'\) setBanner\(null\)/);
});

test('the step that asks for a code is brought into view, and its door opens on the row that answers it', () => {
  assert.match(src('app/vendor-dashboard/payment-options/_components/pay-second-step.tsx'), /useEffect\(\(\) => \{\s*box\.current\?\.scrollIntoView\(/);
  const row = src('app/dashboard/(account)/profile/_components/two-step-row.tsx');
  assert.match(row, /if \(askedFor\) row\.current\?\.scrollIntoView\(/);
  assert.match(row, /<div ref=\{row\}[^>]*data-two-step=/);
});

test('the first steps say "clients", whatever the event', () => {
  for (const f of ['lib/vendor-first-steps.ts', 'lib/supplier-setup.ts'])
    for (const m of src(f).matchAll(/(?:body|title|line|label): (['`])(.*?)\1/g)) assert.doesNotMatch(m[2]!, /\bcouples?\b/i, `${f}: ${m[2]}`);
});

test('the picker of a first card starts with what the shop signed up for', () => {
  const tree = [
    { folderId: 'venue', label: 'Venues', branches: [{ tileId: 'v', label: 'Halls', leaves: [{ canonicalService: 'hall', label: 'Hall' }] }] },
    { folderId: 'food', label: 'Food', branches: [{ tileId: 'c', label: 'Cakes', leaves: [{ canonicalService: 'cake', label: 'Cake' }] }, { tileId: 'k', label: 'Catering', leaves: [{ canonicalService: 'catering', label: 'Catering' }] }] },
  ];
  assert.deepEqual(ownTradeFirst(tree, ['catering']).map((p) => [p.label, ...p.branches.map((b) => b.label)]), [['Food', 'Catering', 'Cakes'], ['Venues', 'Halls']]);
  assert.deepEqual(ownTradeFirst(tree, []), tree);
});

test('once the papers are sent, Today says where they are in line, as the papers page does', () => {
  const line = (documents: { state: string; body: string } | null) =>
    renderToStaticMarkup(createElement(PapersWaitLine, { rail: documents ? ({ steps: [{ key: 'documents', ...documents }] } as never) : null }));
  assert.match(line({ state: 'waiting', body: 'You&#39;re next in line.' }), /data-papers-wait.*Your papers are in/);
  assert.equal(line({ state: 'current', body: 'x' }), '');
  assert.equal(line(null), '');
  assert.match(src('app/vendor-dashboard/page.tsx'), /<PapersWaitLine rail=\{firstSteps\} \/>/);
  assert.match(src('lib/vendor-first-steps.server.ts'), /queueWords: await readQueuePlace\(application\)/);
});

test('no effect hands a scroll back as its clean-up: newer browsers return a promise, and leaving the page would crash', () => {
  const walk = (dir: string): string[] =>
    readdirSync(join(__dirname, '../..', dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [`${dir}/${e.name}`] : [],
    );
  const bad = ['app', 'components', 'lib'].flatMap(walk).filter((p) => /use(?:Layout)?Effect\(\s*\(\)\s*=>\s*[^{\s][^;{]*\.scroll(?:IntoView|To|By)?\(/.test(src(p)));
  assert.deepEqual(bad, []);
});
