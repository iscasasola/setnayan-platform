/**
 * leave-ask-is-one-piece.test.ts — LEAVING A MAKER WITH CHANGES NOT SAVED IS ONE PIECE (owner, 10 Dec 2026: "on seats
 * and event hub maker. they should have the same concept"; "done and the back has the question"; "maybe an X button
 * instead of back button? Done will not leave the screen?"). `components/leave-ask.tsx`: the hook, the X and the
 * question. The seat plan uses it; the Event Hub maker takes it unchanged.
 *
 *   1 · THE QUESTION — "Save your … ?" · Save · Discard · Keep editing, those words, never "Cancel"; drawn on the house
 *       Sheet; nothing drawn while it is closed. Save, Discard and Keep editing each reach the hook's own handler.
 *   2 · THE X — one quiet icon button named "Close" (the maker's way out), the one ActionButton.
 *   3 · THE HOOK — nothing unsaved → `ask` says go now (false) and opens nothing; Save and Discard hand `go` (and the
 *       maker's `ctx`) back to the maker; `links` asks before a link to another page of the app, and lets a new tab, a
 *       download, a modified click and a same-page link go.
 *
 * Sabotage (each goes red): write "Cancel" · draw the question when closed · let `ask` open with nothing unsaved ·
 * drop the new-tab exemption from `links` · make the X a hand-made button.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
const SRC = stripComments(readFileSync(join(process.cwd(), 'components', 'leave-ask.tsx'), 'utf8'));

test('1 · the question: Save · Discard · Keep editing on the house Sheet, never "Cancel", nothing while closed', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { LeaveAskSheet } = await import('../components/leave-ask');
  const noop = () => {};
  const leave = { ask: () => false, open: true, save: noop, discard: noop, keep: noop };
  const html = renderToStaticMarkup(React.createElement(LeaveAskSheet, { leave, title: 'Save your 3 changes?', line: 'You’re leaving the seat plan. Changes you don’t save are lost.' }));
  assert.match(html, /data-leave-ask=""/);
  assert.match(html, /Save your 3 changes\?/);
  assert.match(html, /Changes you don’t save are lost\./);
  for (const word of ['Discard', 'Save', 'Keep editing']) assert.ok(html.includes(`>${word}<`), `"${word}" is not on the question`);
  assert.doesNotMatch(html, /Cancel/, 'the owner ruled out "Cancel"');
  assert.ok(html.indexOf('data-leave-discard') < html.indexOf('data-leave-save'), 'Discard is not before Save');
  const closed = renderToStaticMarkup(React.createElement(LeaveAskSheet, { leave: { ...leave, open: false }, title: 'x', line: 'y' }));
  assert.equal(closed, '', 'the question is drawn while it is closed');
  // The house Sheet, and each word reaches the hook's own handler.
  assert.match(SRC, /import \{ Sheet \} from '@\/app\/_components\/sheet';/);
  assert.match(SRC, /<Sheet open onClose=\{leave\.keep\}/, 'closing the sheet is not Keep editing');
  assert.match(SRC, /label="Discard" onClick=\{leave\.discard\}/);
  assert.match(SRC, /label="Save" waiting=\{saving\} onClick=\{leave\.save\}/);
  assert.match(SRC, /label="Keep editing" onClick=\{leave\.keep\}/);
});

test('2 · the X: one quiet icon button named "Close", the one ActionButton', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { LeaveClose } = await import('../components/leave-ask');
  const html = renderToStaticMarkup(React.createElement(LeaveClose, { onClick: () => {} }));
  assert.match(html, /data-leave-close=""/);
  assert.match(html, /aria-label="Close"|>Close</, 'the X has no name');
  assert.match(SRC, /<ActionButton tone="neutral" quiet iconOnly icon=\{X\} label=\{label\} onClick=\{onClick\} data-leave-close="" \/>/, 'the X is not the one ActionButton');
  assert.doesNotMatch(SRC, /<button\b/, 'a hand-made button');
});

test('3 · the hook: nothing unsaved goes at once; Save and Discard hand go back; links ask before leaving the page', () => {
  const hook = SRC.slice(SRC.indexOf('export function useLeaveAsk'), SRC.indexOf('export function LeaveClose'));
  assert.match(hook, /if \(!latest\.current\.dirty\) return false;\s*setHeld\(\{ go, ctx \}\);\s*return true;/, 'ask opens with nothing unsaved');
  assert.match(hook, /if \(h\) latest\.current\.onSave\(\(\) => goOnceLayerCloses\(h\.go\), h\.ctx\);/, 'Save does not hand go back to the maker');
  assert.match(hook, /if \(h\) latest\.current\.onDiscard\(\(\) => goOnceLayerCloses\(h\.go\), h\.ctx\);/, 'Discard does not hand go back to the maker');
  assert.match(hook, /keep: \(\) => setHeld\(null\)/);
  // links: a capture-phase press on a link to another page asks, then goes by the router.
  assert.match(hook, /if \(!links\) return;/);
  assert.match(hook, /e\.defaultPrevented \|\| e\.button !== 0 \|\| e\.metaKey \|\| e\.ctrlKey \|\| e\.shiftKey \|\| e\.altKey/, 'a modified click is asked about');
  assert.match(hook, /\(a\.target && a\.target !== '_self'\) \|\| a\.hasAttribute\('download'\)/, 'a new tab or a download is asked about');
  assert.match(hook, /url\.origin !== window\.location\.origin \|\| url\.pathname === window\.location\.pathname/, 'a same-page or outside link is asked about');
  assert.match(hook, /if \(ask\(\(\) => router\.push\(to\)\)\) \{\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);/);
  assert.match(hook, /document\.addEventListener\('click', onClick, true\);/, 'links are not caught before the app’s own handlers');
});
