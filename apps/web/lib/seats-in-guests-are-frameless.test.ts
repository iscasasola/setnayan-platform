/**
 * seats-in-guests-are-frameless.test.ts — GUESTS › SEATS: THE 2D FLOOR HAS NO FRAME (R4 slice 6 part 1, owner 2026-10-29:
 * "2D/3D frameless edge to edge"). The 3D room is already frameless in the Maker/Guests (`inMaker` in seating-lab-3d.tsx);
 * the 2D canvas drew a hairline border — in Guests it does not; the Studio keeps it.
 *
 * 🛡 Sabotaged (2026-10-29): the border back on unconditionally → red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

test('the 2D canvas draws its border only outside Guests', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));
  const at = src.indexOf('ref={canvasRef}');
  assert.ok(at > -1, 'the canvas moved — this guard is blind');
  const tag = src.slice(at, src.indexOf('style={{', at));
  // 📐 Slice 2 (edge to edge): in Guests the canvas is the room box over a floor that fills the cell — no border either way.
  const guests = tag.match(/inGuests\s*\?\s*"([^"]*)"\s*:\s*'([^']*)'/);
  const [, inGuestsCls, studioCls] = guests ?? [];
  assert.ok(inGuestsCls !== undefined && studioCls !== undefined, 'the canvas no longer names its Guests and Studio looks apart — this guard is blind');
  assert.doesNotMatch(inGuestsCls, /\bborder\b/, 'the Guests floor has a frame');
  assert.match(studioCls, /\bborder border-ink\/15\b/, 'the Studio canvas lost its hairline');
  assert.doesNotMatch(tag.replace(studioCls, ''), /\bborder\b/, 'a second border is drawn');
});

test('the room\u2019s outline: in Guests it is the Spaces wall — ink, SQUARE — and the Studio keeps its blueprint', () => {
  /* 🏛 SUPERSEDED IN PART, 2026-11-20 (owner, verbatim: *"The Seat Plan here needs to have the same Floor Plan for
     Suppliers on their Spaces"*; the approved drawing draws "Your room · 20 × 30 m" outlined for a room nobody sized).
     This test held "in Guests only for a FIXED room — never the free board"; the Spaces look is drawn for every room
     now. What it ALWAYS held, and still does: the Guests wall is SQUARE (owner 2026-10-29, "remove it" — the rounded
     outline), and the wall is one element, never a frame on the floor itself (the test above). */
  const src = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));
  assert.match(src, /\{inGuests \? \(\s*<>\s*<div className="pointer-events-none absolute inset-0 border-2 border-ink" data-seat-room-wall="spaces" \/>/, 'Guests does not draw the Spaces wall');
  assert.doesNotMatch(src.slice(src.indexOf('data-seat-room-wall="spaces"') - 90, src.indexOf('data-seat-room-wall="spaces"')), /rounded/, 'the Guests wall is rounded');
  assert.match(src, /\) : venueScaled \? \(/, 'the Studio lost its blueprint wall');
});

/* 🪑 SUPERSEDED, 2 Dec 2026 (the approved drawing `prototypes/seat_plan_simple_2026-12-02` in the specs corpus, and
   the owner: "dont forget our 2d designs for the tables and chairs that adapts well to 3d"). This test held the
   29 Oct round slot ("each seat square" was the complaint). The drawing draws every chair as a chair: a 0.42 × 0.38 m
   seat and its back on the side away from the table, filled when taken. What it still holds: a chair never goes back
   to a square tinted tile, and a blank chair stays told apart from a taken one. */
test('every 2D chair is the drawing’s chair — seat and back, facing away, filled in the guest’s colour when taken', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));
  for (const kind of ['taken', 'blank']) {
    const at = src.indexOf(`data-seat-chair="${kind}"`);
    assert.ok(at > -1, `the ${kind} chair moved — this guard is blind`);
    const body = src.slice(at, src.indexOf('</span>', at));
    assert.match(body, /<ChairMark backDeg=\{chairBackDeg\(geo, s0\) \+ rot\}/, `a ${kind} chair is not the drawn chair facing away from its table`);
    assert.doesNotMatch(body, /\brounded-(?:sm|md|lg|none)\b/, `a ${kind} chair is a square tile`);
  }
  const taken = src.slice(src.indexOf('data-seat-chair="taken"'), src.indexOf('</span>', src.indexOf('data-seat-chair="taken"')));
  assert.match(taken, /taken=\{colorFor\(occupant\)\}/, 'a taken chair is not filled in its guest’s colour');
  const blank = src.slice(src.indexOf('data-seat-chair="blank"'), src.indexOf('</span>', src.indexOf('data-seat-chair="blank"')));
  assert.doesNotMatch(blank, /taken=/, 'an empty chair is drawn filled');
  const dock = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seating-context-dock.tsx'), 'utf8');
  assert.match(dock, /export function ChairGlyph[\s\S]*?CHAIR_M[\s\S]*?seatW[\s\S]*?backD/, 'the chair is no longer drawn from the engine’s CHAIR_M');
});
