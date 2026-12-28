/**
 * A CONTROL THE SERVER WOULD REFUSE IS NOT DRAWN READY TO PRESS (25 Dec 2026, the coordinator's walk).
 *
 * The seat is read once, by the event's layout; the Event Hub address, Memory lane, Orders and an accepted quote ask it
 * before they offer a press, and say why in the words the server refuses with. The server's own checks are unchanged.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { quoteCardState } from './quote-card-state';

(globalThis as unknown as { React: unknown }).React = React;
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('a seat reads its own reason, and the hosts read none', async () => {
  const { closedReason } = await import('../app/dashboard/[eventId]/_components/closed-controls');
  assert.equal(closedReason(null, 'photos'), null, 'a host, or a coordinator');
  assert.equal(closedReason({ editable: ['photos'], proposes: false }, 'photos'), null, 'a helper set to Edit');
  assert.match(closedReason({ editable: [], proposes: false }, 'photos')!, /^You can view the photos but not change /);
  assert.ok(closedReason({ editable: ['photos', 'guest_list'], proposes: false }, null), 'a part no seat is given');
  assert.match(closedReason({ editable: ['photos'], proposes: true }, 'photos')!, /propose it from your client page/, 'a supplier proposes, whatever is saved');
});

test('a coordinator the hosts switched Off changes nothing, so every part’s controls are closed to them', async () => {
  const { closedReason } = await import('../app/dashboard/[eventId]/_components/closed-controls');
  const { DELEGATE_AREAS } = await import('./delegate-areas');
  const off = { editable: [], proposes: false };
  for (const area of [...DELEGATE_AREAS, null]) assert.match(closedReason(off, area)!, /^You can view .* but not change (it|them)\.$/, String(area));
  assert.match(src('app/dashboard/[eventId]/layout.tsx'), /<SeatMayChangeProvider [^\n]*: switchedOff \? \{ editable: \[\], proposes: false \} : null\}>/);
});

test('the Event Hub address is shown, not typed, to a seat that may not change it', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SeatMayChangeProvider } = await import('../app/dashboard/[eventId]/_components/closed-controls');
  const { SlugField, AddressField } = await import('../app/dashboard/[eventId]/invitation/_components/slug-field');
  const saveAction = async () => {};
  const fields = [
    React.createElement(SlugField, { eventId: 'E1', initialSlug: 'maria-and-juan', saveAction }),
    React.createElement(AddressField, { eventId: 'E1', slug: 'maria-and-juan', saveAction, owns: true, renamed: false, pricePhp: null, storeShell: false, drafted: null, compact: true }),
  ];
  for (const field of fields) {
    const paint = (seat: { editable: []; proposes: boolean } | null) => renderToStaticMarkup(React.createElement(SeatMayChangeProvider, { seat } as React.ComponentProps<typeof SeatMayChangeProvider>, field));
    assert.match(paint(null), /<input/, 'a host types');
    const closed = paint({ editable: [], proposes: false });
    assert.doesNotMatch(closed, /<input|type="submit"/);
    assert.match(closed, /maria-and-juan/);
    assert.match(closed, /You can view the Event Hub but not change it\./);
  }
});

test('Memory lane’s controls ask for Photos, and where it shows is the hosts’', () => {
  const page = src('app/dashboard/[eventId]/live/page.tsx');
  for (const control of ['WallModeControl', 'LiveWallControls', 'FlashAutoWallToggle', 'KwentoQueue'])
    assert.match(page, new RegExp(`<PartControls area="photos"[^>]*>(?:(?!</PartControls>)[\\s\\S])*<${control}\\b`), control);
  assert.match(page, /hostsAlone=\{membership\.member_type !== 'couple'\}/);
});

test('an accepted quote offers Book to a host, and tells anybody else that it waits for them', () => {
  const at = (more: object) => quoteCardState({ status: 'accepted', isLatest: true, viewer: 'couple', handshake: 'none', ...more });
  assert.equal(at({}).offerLock, true);
  assert.equal(at({ mayAnswer: false }).offerLock, false);
  assert.equal(at({ mayAnswer: false }).note, 'Accepted · the hosts have not booked yet');
  assert.equal(at({ mayAnswer: false, mayBook: true }).offerLock, true, 'while a coordinator may propose a booking');
  assert.equal(at({ mayAnswer: false, handshake: 'requested' }).note, 'Accepted · the hosts asked them to confirm the booking');
  assert.match(src('app/proposals/[publicId]/page.tsx'), /lockTarget && !mayBook \?/);
  assert.match(src('app/dashboard/[eventId]/orders/page.tsx'), /const mayOrder = memberError != null \|\| member\?\.member_type === 'couple';/);
});

test('the sponsors and the paperwork close as the server closes them: no part opens them to a seat', () => {
  const closes = /await refuseLimitedHelper\(formData\.get\('event_id'\), null\)/;
  assert.match(src('app/dashboard/[eventId]/sponsors/actions.ts'), closes);
  assert.doesNotMatch(src('app/dashboard/[eventId]/sponsors/actions.ts'), /refuseLimitedHelper\([^)]*\), '/);
  assert.match(src('app/dashboard/[eventId]/sponsors/page.tsx'), /<PartControls area=\{null\} say/);
  assert.match(src('app/dashboard/[eventId]/paperwork/page.tsx'), /<PartControls area=\{null\} say/);
});

test('presses that are the hosts’ alone are offered to a host', () => {
  assert.match(src('app/dashboard/[eventId]/layout.tsx'), /<SeatMayChangeProvider host=\{membership\?\.member_type === 'couple'\}/);
  assert.match(src('app/dashboard/[eventId]/schedule/_components/planning-todo-controls.tsx'), /disabled=\{pending \|\| !host\}/, 'the to-do list');
  // General and the role groups hold the hosts and the guests they are for (`chat_group_member_ids`).
  assert.match(src('app/dashboard/[eventId]/messages/_components/event-groups.tsx'), /const opener = me === 'host';/);
  assert.match(src('app/dashboard/[eventId]/guests/checkin/_components/checkin-desk.tsx'), /<p role="status" data-desk-looks-only[^>]*>\{closedWhy\}</, 'the door');
});

test('closing out the day and the nikah details are drawn ready only for a seat whose press is taken', () => {
  const page = (rel: string) => stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]', rel), 'utf8'));
  assert.match(page('clearance/page.tsx'), /<PartControls area=\{null\} say className="mt-6">\s*<ConfirmForm[\s\S]*?<\/ConfirmForm>\s*<\/PartControls>/);
  assert.match(page('nikah/page.tsx'), /<PartControls area=\{null\} say>\s*<NikahEssentialsCard/);
  assert.match(page('_components/day-of-mode/grid.tsx'), /<DoorWhenOpen area=\{null\}>\s*<ActionButton[\s\S]*?\/clearance`\}[\s\S]*?<\/DoorWhenOpen>/);
});
