/**
 * 🗺 SEATS 2D IS THE ROOM, LIST IS THE PEOPLE (owner 2026-11-01, DECISION_LOG — supersedes the same-day "2D does the
 * same"). Owner, on 2D where tapping Table 5 opened a full sheet over the map: *"this makes it impossible for me to move
 * the table."*
 *
 * The PROPERTIES (Guests › Seats, the 2D plan — `roomOnly`):
 *   1. A picked table opens NO sheet and NO dock: its verbs are ONE slim bar in the thumb row — Rotate · Shape ▾ ·
 *      Seats − N + · ⋯ (Name… · Swap with another table… · Link… / Unlink · Delete).
 *   2. No guest list: the guests column is not drawn (and an empty column takes no room); the filter's "People" door is
 *      gone; a table pick does not raise the people sheet.
 *   3. A name or an empty seat has no press of its OWN (the press goes on to the room, which pans on a drag). Re-aimed
 *      14 Dec 2026 (owner: the guest card, Pick a guest and Swap could not be reached from the plan): the room reads a
 *      TAP that lifts on a chair as that chair's (`chairUnder` → `tapChair`) — 🔒 lib/the-plan-chairs-take-a-tap.test.ts.
 *   5. The PICKED table drags — on a phone too (the owner could not move a table); everything else keeps planPress.
 *   4. A booth a booked supplier runs opens the supplier card (the 3D walk's `BoothVendorCard`), mapped by the one
 *      `boothCardFromRow` (public business identity only).
 *
 * SABOTAGE (each seen RED, then restored): the table dock back in 2D · the guests portal back on in 2D.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { boothCardFromRow, boothHasSupplier } from '@/lib/booth-card-from-row';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const ED = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));

test('0 · 2D in Guests is the room', () => {
  assert.match(ED, /const roomOnly = inGuests && !in3d && view === 'plan';/);
});

test('1 · a picked table: no dock, no sheet — ONE small menu on the plan (drawing #8920)', () => {
  assert.match(ED, /if \(roomOnly && dockPrimary === 'table'\) return null;/, 'the table dock is drawn over the 2D map again');
  const bar = ED.slice(ED.indexOf('const tableMenu = barTable'), ED.indexOf('const partMenu ='));
  assert.ok(bar.length > 100, 'the table\'s small menu is gone');
  /* 🖼 2 Dec 2026 drawing: Style (the style as pictures, in a sheet) · Turn (45°) · Seats. 9 Dec 2026 (drawing #8920,
     approved): the same three, in a small card anchored to the table (`SeatTapMenu`); the ⋯ is the house Sheet. */
  for (const piece of [/onClick: \(\) => setStyleSheetFor\(st\.table_id\)/, /turn: \{ onClick: \(\) => rotateTable\(st, 45\) \}/, /seats: \{ strip: dockSeatsStepper\(st\) \}/, /<SeatTapMenu/, /'data-seat-table-bar': st\.table_id/]) assert.match(bar, piece);
  assert.match(ED, /<Sheet open onClose=\{\(\) => setStyleSheetFor\(null\)\}[\s\S]{0,600}<ShapePicker/, 'Style does not open the pictures');
  // Every control the old ⋯ had still has a home under More: name, kind, swap, link or unlink, remove.
  for (const k of ['data-seat-table-name', 'data-seat-table-kind', 'armSwap(st)', 'doUnlink(st.table_id)', 'setLinkFrom(', 'requestRemoveTable(st)']) assert.ok(bar.includes(k), `More lacks ${k}`);
  /* 2026-11-16 / 11-20: the tray, the Add box and the empty floor's first step stay over the thumb row; a pick is not. */
  // (📐 F, 12 Dec 2026: in view, `planLook`, nothing floats over the thumb at all.)
  assert.match(ED, /const overThumb = (?:in3d \? null : )?(?:peopleOn \? seatBar : )?(?:planLook \? null : )?seatPop \?\? \(addBar \? <>\{seatTray\}\{addBar\}<\/> : startCard \?\? seatTray\);/, 'a pick rides in the thumb row again');
  assert.match(ED, /\{overThumb\}/);
});

test('2 · no guest list in 2D', () => {
  /* 2b (approved drawing `desktop-light`; controller B1, 11 Dec 2026): on the People step the step itself is the list and
     the tables, so the guests rail steps aside there — that ONE clause, no other. The rail stays on in 2D outside People,
     and the Studio's phone sheet is unchanged. */
  assert.match(ED, /<SeatPlanPortal name="guests" on=\{!peopleInSheet && !roomOnly && !\(stepsOn && seatStop === 'people'\)\}>/, 'the guest list is drawn beside the 2D plan');
  assert.match(ED, /const peopleInSheet = studioSeat && isPhone;/, 'the Studio phone sheet changed');
  // 7 Dec 2026 (review of #8827/#8831): no pick raises it in 2D — a table's verbs are the table bar, a part's the part bar.
  assert.match(ED, /if \(peopleInSheet && seatPieceKey && !roomOnly\) setPeopleOpen\(true\);/, 'a pick in 2D raises the people sheet');
  assert.match(ED, /extras: peopleInSheet && !roomOnly/, 'the "People" door is offered in 2D');
  const slot = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/seating/_components/seat-plan-in-guests.tsx'), 'utf8'));
  assert.match(slot, /<SeatPlanSlot name="guests" className=\{`[^`]*md:\[&:not\(:empty\)\]:flex/, 'an empty guests column still takes room');
});

test('3 · a name or an empty seat has no press of its own in 2D (the room reads its tap)', () => {
  // Re-aimed 14 Dec 2026: the chairs still step aside so a drag pans the room; their TAP is now read by the room
  // (lib/the-plan-chairs-take-a-tap.test.ts), so the guest card / Pick a guest are reachable.
  const chairs = [...ED.matchAll(/onPointerDown=\{\(e\) => \{\s*if \(roomOnly\) return;\s*e\.stopPropagation\(\);/g)];
  assert.equal(chairs.length, 2, 'a 2D seat (taken or empty) grabs its own press again — a drag over it no longer pans');
  assert.match(ED, /tapChair\(chairHit\)/, 'the room no longer hands a chair its tap');
});

test('5 · the picked table drags, on a phone too', () => {
  assert.match(ED, /const tablePress = \(t: EventTableRow\): 'tap' \| 'drag' => \(roomOnly && highlightId === t\.table_id \? 'drag' : press\);/);
  const hubs = [...ED.matchAll(/onPointerDown=\{tablePress\(t\) === 'drag' \? onHubPointerDown\(t\) : onTapDown\('table', t\.table_id\)\}/g)];
  assert.equal(hubs.length, 2, 'a table hub ignores the picked-table drag');
  // …and it LANDS where it is dropped (owner 10 Dec 2026: the "Drop here?" bubble is gone; a refusal is one line).
  assert.match(ED, /const landDrop = \(commit: \(\) => void\) => commit\(\);/);
});

test('4 · a supplier’s booth opens THE supplier card, with public identity only', () => {
  assert.match(ED, /roomOnly && !roomPartsEditing && d\.kind === 'booth' && booths\.some\(\(b\) => b\.booth_id === d\.id && boothHasSupplier\(b\)\)/, 'a dragged-mode booth tap does not open the card');
  assert.match(ED, /if \(roomOnly && !roomPartsEditing && tap\.kind === 'booth' && booths\.some\(\(b\) => b\.booth_id === tap\.id && boothHasSupplier\(b\)\)\) \{/, 'a phone booth tap does not open the card');
  assert.match(ED, /<BoothVendorCard booth=\{boothCardRow \? boothCardFromRow\(boothCardRow\) : null\}/);
  const card = boothCardFromRow({
    booth_id: 'b1', event_id: 'e', booth_type: 'live_cooking', label: 'Lechon', x_pos: 10, y_pos: 20, sort_order: 0, zone: 'reception',
    event_vendor_id: 'v', offerings: 'Lechon de leche',
    vendor: { vendor_name: 'Juan’s Lechon', category: 'catering', logo_url: 'r2://x', tier: 'pro', slug: 'juans', bookable: true, boothAddonActive: false },
  } as never);
  assert.equal(card.vendor?.name, 'Juan’s Lechon');
  assert.equal(card.vendor?.logoUrl, null, 'a raw stored ref must never reach an <img>');
  assert.equal(card.offerings, 'Lechon de leche');
  assert.equal(boothHasSupplier({ vendor: null }), false);
});
