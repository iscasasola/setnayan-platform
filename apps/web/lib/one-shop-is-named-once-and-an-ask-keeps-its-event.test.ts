/** 🗓 A shop with several bookings is named once when a day does not fit; an ask from an event's link is for that event. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clashReason, shopsThatClash, type DateClash } from './date-fits-booked';
import { inquireEventOf } from './shop-inquire';

const booking = (vendorId: string, shop: string | null, name = 'Light House', service = 'Photographer'): DateClash => ({ vendorId, shop, name, service, href: `/${vendorId}` });

test('three bookings of one photographer read as one photographer', () => {
  assert.equal(clashReason(['Photographer', 'Photographer', 'Photographer'], 'day'), 'Your photographer is booked elsewhere that day.');
  assert.equal(clashReason(['Photographer', 'Florist', 'Photographer'], 'day'), 'Your photographer and your florist are booked elsewhere that day.');
});

test('the shop is named once, two shops of the same name stay two, and one off the platform stays itself', () => {
  const list = [booking('a', 's1'), booking('b', 's1'), booking('c', 's2'), booking('d', null, 'Tita Luz'), booking('e', null, 'Tita Luz')];
  assert.deepEqual(shopsThatClash(list).map((c) => c.vendorId), ['a', 'c', 'd', 'e']);
});

test('the ask itself still goes to every booking', () => {
  const src = readFileSync(join(__dirname, 'date-change.server.ts'), 'utf8');
  assert.match(src, /p_event_vendor_ids: clash\.clash\.map\(\(c\) => c\.vendorId\)/);
});

test('a shop page opened from an event’s suppliers list asks for that event', () => {
  assert.equal(inquireEventOf('?service=S89S-X&event=e1'), 'e1');
  assert.equal(inquireEventOf('?service=S89S-X&event='), null);
  assert.equal(inquireEventOf(''), null);
  const sheet = readFileSync(join(__dirname, '..', 'app/v/[slug]/_components/inquire-sheet.tsx'), 'utf8');
  // Only an event of the viewer's own list is ever picked; the one they just started wins.
  assert.match(sheet, /const from = made \?\? inquireEventOf\(window\.location\.search\);\s*setEventId\(from && events\.some\(\(e\) => e\.eventId === from\) \? from :/);
});
