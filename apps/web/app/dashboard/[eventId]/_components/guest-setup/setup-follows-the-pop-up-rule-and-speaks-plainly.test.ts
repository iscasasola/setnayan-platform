/**
 * setup-follows-the-pop-up-rule-and-speaks-plainly.test.ts — STEP 3C of Guests › Setup.
 *
 * (1) THE FINALIZE POP-UP follows the pop-up rule (owner 2026-10-08): drawn by `GuestPopup` on <body> — above the bottom bar,
 *     dark and blurred behind, a tap on the dark closes it, nothing behind works or scrolls — mounted only while open, and a
 *     press in flight cannot be closed away. No shared `Sheet`, no hand portal, no terracotta; "Not now" is the neutral
 *     button and "Finalize" the OK-toned filled one.
 * (2) EVERY REFUSAL IN THE SETUP VIEW IS ONE PLAIN SENTENCE (controller 2026-10-09: a host never reads database words): a
 *     refused save of the asks / how guests get in, a refused Finalize or Reopen, and a refused Reply by date. The action's
 *     own words are kept only when they are a plain sentence (`plain-refusal.ts`).
 *
 * SABOTAGE (each seen RED, then restored): the pop-up back on `Sheet` · the save refusal printing the action's text ·
 * Finalize printing `res.error` · the Reply by wrapper dropped · the close guard dropped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { keepInPlainWords } from './setup-frames';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROWS = stripComments(readFileSync(join(HERE, 'guest-setup-rows.tsx'), 'utf8'));

test('(1) the Finalize pop-up is the CONFIRM BOX — GuestPopup kind="confirm", mounted only while open, not closable mid-press', () => {
  assert.match(ROWS, /\{open \? \(\s*<GuestPopup kind="confirm" onClose=\{\(\) => \(pending \? undefined : setOpen\(false\)\)\} labelledById="setup-finalize-title">/);
  assert.match(ROWS, /<GuestConfirmActions\s+keep=\{<ActionButton tone="neutral"/, 'Not now is not the neutral, first button');
  assert.match(ROWS, /data-finalize-sheet=""/);
  assert.doesNotMatch(ROWS, /rootClassName|panelClassName|@\/app\/_components\/sheet|<Sheet\b|createPortal|react-dom|terracotta|bg-ink\/|backdrop-blur/, 'the old sheet, a hand layout, a hand portal, terracotta or a wash is back');
});

test('(1b) Finalize is the OK-toned filled step, Not now is neutral — one filled step in the pop-up', () => {
  const at = ROWS.indexOf("label={pending ? 'Finalizing…'");
  assert.ok(at > 0, 'the confirm button is gone');
  assert.match(ROWS.slice(at - 120, at), /tone="ok"\s+main/);
  assert.match(ROWS, /keep=\{<ActionButton tone="neutral" icon=\{X\} label=\{FINALIZE_SHEET\.cancel\}/);
  assert.ok(ROWS.indexOf('keep={') < ROWS.indexOf('go={'), 'the doing button comes first');
});

test('(2) a refused save, Finalize and Reopen are told in the page’s own sentence', () => {
  assert.match(ROWS, /refused = plainRefusal\(r\.error, 'Please try again\.'\)/);
  assert.doesNotMatch(ROWS, /refused = r\.error/);
  assert.match(ROWS, /setError\(plainRefusal\(res\.error, 'Couldn’t finalize the list\. Try again\.'\)\)/);
  assert.match(ROWS, /setError\(plainRefusal\(res\.error, 'Couldn’t reopen the list\. Try again\.'\)\)/);
  assert.doesNotMatch(ROWS, /setError\(res\.error\)/, 'a refusal is printed raw');
});

test('(2b) a refused Reply by date: the database’s words become a sentence, a plain one stays', async () => {
  const raw = keepInPlainWords(async () => ({ ok: false, error: 'It is back as it was. invalid input syntax for type date: "2027-02-30"' }));
  assert.deepEqual(await raw('2027-02-30'), { ok: false, error: 'The reply-by date did not save, so it is back as it was.' });
  const plain = keepInPlainWords(async () => ({ ok: false, error: 'It is back as it was. Please try again.' }));
  assert.deepEqual(await plain('2027-02-01'), { ok: false, error: 'It is back as it was. Please try again.' });
  const ok = keepInPlainWords(async () => ({ ok: true }));
  assert.deepEqual(await ok('2027-02-01'), { ok: true });
  const frames = stripComments(readFileSync(join(HERE, 'setup-frames.tsx'), 'utf8'));
  assert.match(frames, /onKeep=\{keepInPlainWords\(row\.keep\)\}/, 'Setup’s Reply by does not use the plain wrapper');
});

test('(3) the slots the page hands the screen are single children, not list members (the lab’s dev overlay: "Each child in a list should have a unique key")', () => {
  const screen = stripComments(readFileSync(join(HERE, '..', '..', 'guests', '_components', 'guests-screen.tsx'), 'utf8'));
  const handed = stripComments(readFileSync(join(HERE, '..', '..', 'guests', '_components', 'handed.tsx'), 'utf8'));
  assert.match(handed, /export function Handed\(\{ children \}: \{ children: ReactNode \}\) \{\s*return <>\{children\}<\/>;\s*\}/);
  assert.match(screen, /import \{ Handed \} from '\.\/handed';/);
  const cell = stripComments(readFileSync(join(HERE, '..', '..', 'guests', '_components', 'guest-invite-cell.tsx'), 'utf8'));
  assert.equal((cell.match(/\{more \? <Handed>\{more\}<\/Handed> : null\}/g) ?? []).length, 2, 'the Invite cell draws the ⋯ the page hands it among its children again');
  assert.doesNotMatch(cell, /[^>]\{more\}[^<]/, 'the ⋯ is placed bare among the cell’s children');
  assert.match(screen, /\{empty && !q \? <Handed>\{empty\}<\/Handed> : null\}/, 'the empty slot sits among the list’s children again');
  // ⚙ Guests ⚙ (2026-10-27): the Setup slot is the sheet's rows — the ⚙'s ONE child, never a list member.
  // ☑ (2026-10-28) the rows sit inside `PickWhoContext` so Pick who works in place — still the ⚙'s ONE child.
  // 👣 (1 Dec 2026, simpler event dashboard G3) …and was inside `OpenMarchContext`, so ⚙ › March opened the March in
  // place — until F (owner 12 Dec 2026, "Approve F"): March left ⚙ for Show & sort's "Show as", and the provider went.
  // ⓘ (seat plan 2a, 11 Dec 2026): the page's ⓘ moved into ⚙ as ONE static "Help with this page" row above the Setup
  // rows. A static sibling is not a list member (no key warning); the `{setup}` slot is still its provider's ONE child.
  assert.match(screen, /<MenuSettingsButton menu="guests"[^>]*>\s*(?:\{props\.info \? \(\s*<div [^>]*data-guests-info="">\s*<span [^>]*>Help with this page<\/span>\s*\{props\.info\}\s*<\/div>\s*\) : null\}\s*)?<PickWhoContext\.Provider value=\{[^}]*\}>\{setup\}<\/PickWhoContext\.Provider>\s*<\/MenuSettingsButton>/, 'the Setup slot is not the ⚙ sheet’s single child');
});

test('(4) Invitations draws no pass picture — the Event Pass lives in Prints (owner 2026-10-28 "yes")', () => {
  // Asked "Why is the invitation here? Shouldn't that be on prints?", the owner said yes: Guests ⚙ › Invitations is the
  // count · Send to N · Pick who, nothing more. The pass stays in Prints (`PRINT_PIECES.pass`) and on each guest's card.
  const rows = stripComments(readFileSync(join(HERE, 'guest-setup-rows.tsx'), 'utf8'));
  assert.doesNotMatch(rows, /passSrc|data-setup-pass|hub-print\/pass/, 'the Invitations row draws the pass picture again');
  const panel = stripComments(readFileSync(join(HERE, '..', '..', 'guests', 'invite', '_components', 'invite-panel.tsx'), 'utf8'));
  assert.doesNotMatch(panel, /passSrc=/, 'the Setup view hands a pass picture again');
});
