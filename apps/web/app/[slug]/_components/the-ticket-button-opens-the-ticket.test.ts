/**
 * "SHOW MY QR" OPENS THE TICKET — guest walk, 24 Dec 2026 (360 and 390 px, the event day).
 *
 * On the day the Live tab's one main button, "Show my QR", only changed the address to `/slug#site-pass`: the ticket
 * stood on the hidden Me tab and nothing moved. The button is a Next `<Link>`, which calls `preventDefault` and pushes
 * the address (no `hashchange`), so the tab shell saw a press that was "already handled". The shell now reads such a
 * press on the way DOWN. These run the rule itself and hold the wiring.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { markOnThisPage } from '../_lib/hub-tabs';
import { PASS_ANCHOR } from '@/lib/arrival-action';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('the page’s own address with a mark is a mark on this page', () => {
  assert.equal(markOnThisPage(`/maria-and-jose#${PASS_ANCHOR}`, '/maria-and-jose'), PASS_ANCHOR);
  assert.equal(markOnThisPage(`#${PASS_ANCHOR}`, '/maria-and-jose'), PASS_ANCHOR);
  assert.equal(markOnThisPage(`/Maria-and-Jose#${PASS_ANCHOR}`, '/maria-and-jose'), PASS_ANCHOR, 'a capital in a typed address broke the button');
});

test('anything else is left to the browser', () => {
  for (const href of [null, undefined, '', '#', '/maria-and-jose', '?tab=me', '/other-event#site-pass', '/maria-and-jose/find-seat#top', '/maria-and-jose?tab=me#site-pass', 'https://example.com/#site-pass', '#%E0%A4%A']) {
    assert.equal(markOnThisPage(href, '/maria-and-jose'), null, String(href));
  }
});

test('the tab shell reads it before the link does, and leaves a sheet’s own links alone', () => {
  const shell = read('app/[slug]/_components/hub/hub-shell.tsx');
  assert.match(shell, /document\.addEventListener\('click', onClickFirst, true\);/, 'the press is read after `<Link>` has taken it');
  assert.match(shell, /document\.removeEventListener\('click', onClickFirst, true\);/, 'the listener is never taken off');
  const first = shell.slice(shell.indexOf('const onClickFirst'), shell.indexOf('const onHash'));
  assert.match(first, /if \(e\.defaultPrevented \|\|/, 'a press already handled is handled twice');
  assert.match(first, /link\.closest\('\[role=dialog\]'\)/);
  assert.match(first, /if \(!id \|\| hashOpensSheet\(id\)\) return;/, 'the reply sheet lost its own mark');
  assert.match(first, /e\.preventDefault\(\);\s*openMark\(id, 'push'\);/, 'Back no longer returns to the tab the guest was on');
});

test('a guest who said no, with no table, is not sent to find a seat', async () => {
  (globalThis as unknown as { React: unknown }).React = React;
  const { SeatDoorLine } = await import('./seat-door-line');
  const draw = (p: object) => renderToStaticMarkup(React.createElement(SeatDoorLine, { slug: 'fx', tableLabel: null, ...p } as never));
  assert.equal(draw({ saidNo: true }), '');
  assert.match(draw({ saidNo: false }), /Find your seat/);
  assert.match(draw({ saidNo: true, tableLabel: 'Table 4' }), /Your seat · Table 4/, 'a guest whose table was kept lost the line');
  const src = read('app/[slug]/_components/seat-door-line.tsx');
  assert.ok(src.indexOf('if (unreadable') < src.indexOf('if (saidNo &&'), 'a failed read reads as no seat');
  assert.match(read('app/[slug]/page.tsx'), /<SeatDoorLine [^>]*saidNo=\{guest\.rsvp_status === 'declined'\}/);
});
