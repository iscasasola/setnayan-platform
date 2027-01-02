/**
 * THE INVITED SUPPLIER'S ROAD (walk 2 Jan 2027: a wedding whose hosts invited the first shop).
 *   1 · let in, and the event still waits for the shop's basics → the notice and Today say what is left, and the
 *       event's own page asks for it in place;
 *   2 · one condition decides whether a client's event waits at all;
 *   3 · the claim door never says the hosts recorded something they did not;
 *   4 · Approve card stands in the bar; the email step says a link is sent, before the work.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';

import { stripComments } from './strip-comments';
import { claimAnswerNotice } from './claim-access-wait';
import { ClaimWaitLines } from '../app/vendor-dashboard/_components/claim-wait-lines';
import { clientEventHoldTitle, clientEventWaits, isClientEventPage, pageIsHeld, setupLeftInWords, type BasicSetupHold } from './basic-setup-gate';
import { CLAIM_EMAIL_LINK_LINE, claimKeptElsewhereLine } from './supplier-onboarding';
import { claimStaysLine } from './self-added-price-basis';

(globalThis as { React?: typeof React }).React = React;
const WEB = join(import.meta.dirname, '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const HOLD: BasicSetupHold = { missing: ['maps_pin', 'in_business_since_year'], missingLabels: ['Company address', 'In business since'] };

test('1 · the notice says what is left — never "open it to see your day" over a page that stays shut', () => {
  const left = setupLeftInWords(HOLD);
  assert.equal(left, 'your company address and the year you started');
  const held = claimAnswerNotice({ approved: true, booked: true, eventId: 'E1', eventName: 'Mara & Santos', left });
  assert.equal(held.title, 'Mara & Santos let you in');
  assert.equal(held.body, 'Add your company address and the year you started, then their event opens.');
  assert.equal(held.relatedUrl, '/vendor-dashboard/clients/E1', 'the press no longer lands where the boxes are');
  const open = claimAnswerNotice({ approved: true, booked: true, eventId: 'E1', eventName: 'Mara & Santos', left: null });
  assert.match(open.body, /Open it to see your day/);
  // Not booked: the chat is where it is agreed, and the chat is open while the basics are missing.
  const chat = claimAnswerNotice({ approved: true, booked: false, eventId: 'E1', eventName: 'Mara & Santos', left });
  assert.equal(chat.relatedUrl, '/vendor-dashboard/messages');
});

test('1 · Today names the client who let them in only while something is left', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const read = { ok: true as const, waits: [], letIn: [{ requestId: 'r1', eventId: 'E1', eventName: 'Mara & Santos' }] };
  const waits = renderToStaticMarkup(React.createElement(ClaimWaitLines, { read, left: 'your company address' }));
  assert.ok(waits.includes('Mara &amp; Santos let you in'), waits);
  assert.ok(waits.includes('Add your company address, then their event opens.'), waits);
  assert.ok(waits.includes('href="/vendor-dashboard/clients/E1"'), waits);
  assert.equal(renderToStaticMarkup(React.createElement(ClaimWaitLines, { read, left: null })), '');
});

test('1 · the event’s own page asks for the boxes with Your details’ own rows', () => {
  assert.equal(clientEventHoldTitle(HOLD), '2 details first, then the event opens');
  assert.equal(clientEventHoldTitle({ missing: ['maps_pin'], missingLabels: ['Company address'] }), 'One detail first, then the event opens');
  const hold = src('app/vendor-dashboard/_components/basic-setup-hold.tsx');
  assert.match(hold, /const event = fields !== null && isClientEventPage\(pathname\);/);
  assert.match(hold, /\{event \? \(\s*<div className="mt-4">\s*<SetupBeforeEvent hold=\{hold\} data=\{fields\} \/>/);
  assert.match(hold, /dynamic\(\(\) => import\('\.\/setup-before-event'\)/, 'the rows and their map load with every supplier page');
  const boxes = src('app/vendor-dashboard/_components/setup-before-event.tsx');
  assert.match(boxes, /<EditableRow/);
  assert.doesNotMatch(boxes, /<input|useActionState|<form/, 'a second editor for the same details');
});

test('2 · ONE condition: whether a client’s event waits — the page, the notice and Today all ask it', () => {
  const page = '/vendor-dashboard/clients/E1';
  assert.equal(isClientEventPage(page), true);
  assert.equal(isClientEventPage('/vendor-dashboard/clients'), false);
  assert.equal(isClientEventPage('/vendor-dashboard/on-the-day/live/E1'), true);
  assert.equal(isClientEventPage('/vendor-dashboard/on-the-day'), false);
  assert.equal(pageIsHeld(page, HOLD), false, 'an invited supplier opens the event before the basic setup (owner 2 Jan 2027)');
  assert.equal(clientEventWaits(HOLD), false);
  assert.equal(pageIsHeld('/vendor-dashboard/clients', HOLD), true, 'the list is not part of the condition');
  assert.equal(clientEventWaits(HOLD, true), true);
  assert.equal(clientEventWaits(HOLD, false), false);
  assert.equal(clientEventWaits(null, true), false);
  assert.match(src('lib/basic-setup-gate.ts'), /if \(isClientEventPage\(path\) && !clientEventWaits\(hold\)\) return false;/);
  assert.match(src('app/dashboard/[eventId]/access-requests/actions.ts'), /left: hold && clientEventWaits\(hold\) \? setupLeftInWords\(hold\) : null/);
  for (const f of ['app/vendor-dashboard/page.tsx', 'app/vendor-dashboard/layout.tsx', 'app/dashboard/[eventId]/access-requests/actions.ts'])
    assert.doesNotMatch(src(f), /CLIENT_EVENT_WAITS_FOR_SETUP/, `${f} reads the switch itself`);
});

test('3 · the claim door says "they recorded" only over what they wrote', () => {
  const door = src('app/open-shop/_components/claim-door.tsx');
  assert.match(door, /basisFromRecord: record\.price != null \|\| pre\.basis !== 'fixed'/);
  assert.match(door, /recordPrice=\{record\.price \?\? null\}/);
  assert.match(door, /const stays = claimStaysLine\(inviter, basis, recordPrice, agreedCount\);/, 'a price the supplier typed reads as the hosts’ booking');
  assert.equal(claimStaysLine('Mara & Santos', 'fixed', null, null), null);
  assert.doesNotMatch(door, /they booked you for|the booking stays in Clients/);
  // Every "Pre-filled with …" goes through the one helper that asks whether it was.
  assert.doesNotMatch(door, /tip=.*Pre-filled|\. Pre-filled with \$\{inviter\}/);
  assert.match(door, /\.\.\.\(has\('price'\) \|\| has\('incl'\)\s*\?/, 'a "Booked" row is drawn over nothing');
});

test('4 · Approve card is the bar’s main button, and the link is said at the email box — only when one is sent', () => {
  const door = src('app/open-shop/_components/claim-door.tsx');
  assert.match(door, /primary = i === 0 \? \{ label: 'Approve card', onClick: \(\) => choose\('approve'\) \}/);
  assert.equal(door.match(/label="Approve card"|label: 'Approve card'/g)?.length, 1, 'Approve card is drawn twice');
  assert.match(door, /\{mailsALink \? \(\s*<span[^>]*data-claim-door-email-link="">\s*\{CLAIM_EMAIL_LINK_LINE\}/);
  assert.match(src('app/open-shop/page.tsx'), /mailsALink=\{isEmailVerificationRequired\(\)\}/);
  // Back from the link with the answers kept: the last screen, not step 2 again.
  assert.match(door, /startOnAccount && !\(signedIn && saved\.atEnd\) \? 'account' : startOnAccount \? 'plan' :/);
});

test('a press with a box still empty names it and opens it — the boxes never just fold away', () => {
  const form = stripComments(readFileSync(join(import.meta.dirname, '../app/vendor-dashboard/_components/setup-before-event.tsx'), 'utf8'));
  assert.match(form, /setEmpty\(hold\.missingLabels\[blank\] \?\? key\);\s*setOpen\(key\);/);
  assert.match(form, /\$\{empty\} is still empty\./);
  // What is written is saved first either way: the press leaves the box before it looks.
  assert.ok(form.indexOf('blur()') < form.indexOf('findIndex'));
});

test('back from the mail in another browser: the door says what was typed is not here', () => {
  assert.match(CLAIM_EMAIL_LINK_LINE, /on this phone, in this browser/);
  assert.equal(claimKeptElsewhereLine('Mara & Santos'), 'What you filled in before stayed in the other browser. This one starts from what Mara & Santos wrote: please fill in the rest again.');
  const door = src('app/open-shop/_components/claim-door.tsx');
  // Only when nothing was kept here; the same browser brings its answers back and says nothing.
  assert.match(door, /if \(!raw && startOnAccount && signedIn\) setKeptElsewhere\(true\);/);
});

test('only the setup hold is lifted: the day page still asks who is on the event, and sends anybody else away', () => {
  const day = src('app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx');
  const gone = day.indexOf('if (!booking) redirect(notYet);');
  const clock = day.indexOf("clockPartOpen(eventClockOf(clockRow), 'supplier_today')) redirect(notYet);");
  const fee = day.indexOf('resolveEventFeeGate(profile.vendor_profile_id, eventId)');
  assert.ok(gone > 0 && clock > gone && fee > clock, 'the booking, the day and the fee are no longer asked first');
  assert.doesNotMatch(day, /basic-setup-gate|CLIENT_EVENT_WAITS/);
  // Where it sends them is a page that waits for the setup, as before.
  assert.equal(pageIsHeld('/vendor-dashboard/on-the-day', HOLD), true);
});

test('the first screen after "Open my shop" is never a closed page', () => {
  // The guided card page waits for the setup, so finalize asks the same rule before it sends anybody there.
  assert.equal(pageIsHeld('/vendor-dashboard/services/new/florist', HOLD), true);
  assert.equal(pageIsHeld('/vendor-dashboard', HOLD), false);
  const end = src('app/vendor/claim/[token]/finalize/page.tsx');
  assert.match(end, /const setupHold = await readSetupHoldOfShop\(vendorProfileId\);\s*if \(data\.invite\.source !== 'admin' && !cardCarry\)/);
  assert.match(end, /\(count \?\? 0\) === 0 && !pageIsHeld\(newCard, setupHold\)\)/);
  assert.match(end, /makerPath && !pageIsHeld\(makerPath\.split\('\?'\)\[0\]!, setupHold\)\s*\? makerPath\s*: claimedWelcomePath\(cardCarry\)/);
});
