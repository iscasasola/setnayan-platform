/**
 * the-room-name-clears-the-look-switch.test.ts — THE ROOM'S NAME IS NEVER UNDER THE 2D | 3D | GRID SWITCH (QA walk,
 * 16 Dec 2026). At 1280–1440 the room is centred in the plan's frame and its top-left corner — where "Your room ·
 * 34 × 24 m" is written — stood under the switch that floats at the frame's top left.
 *
 *   1 · THE STEP — the name steps clear by the shorter way when the two meet (the boxes measured in the walk), and does
 *       not move when they do not (a phone: the room starts lower).
 *   2 · THE EDITOR ASKS — the name and the switch are measured where they are drawn, and the name wears the step.
 *
 * Sabotage (each goes red): return no step when the boxes meet · drop the `ref` from the switch or the name.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { ROOM_NAME_GAP_PX, roomNameStep, type ScreenBox } from '@/lib/room-name-clears-the-switch';

const meets = (a: ScreenBox, b: ScreenBox) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const moved = (a: ScreenBox, s: { x: number; y: number }): ScreenBox => ({ left: a.left + s.x, right: a.right + s.x, top: a.top + s.y, bottom: a.bottom + s.y });

test('1 · the name steps clear of the switch when they meet, and only then', () => {
  // The walk's own boxes. The switch: 122 × 44 at the frame's top left.
  const SWITCH: ScreenBox = { left: 264, top: 209, right: 386, bottom: 253 };
  for (const [what, name] of [
    ['1440 × 900', { left: 382, top: 229, right: 425, bottom: 247 }],
    ['1280 × 800', { left: 369, top: 226, right: 412, bottom: 244 }],
  ] as Array<[string, ScreenBox]>) {
    assert.ok(meets(name, SWITCH), `${what}: the name stood under the switch`);
    const step = roomNameStep(name, SWITCH);
    assert.ok(step.x > 0 || step.y > 0, `${what}: it steps`);
    const now = moved(name, step);
    assert.ok(!meets(now, SWITCH), `${what}: clear of the switch`);
    assert.ok(now.left - SWITCH.right >= ROOM_NAME_GAP_PX || now.top - SWITCH.bottom >= ROOM_NAME_GAP_PX, `${what}: with a gap`);
    assert.ok(step.x + step.y <= 40, `${what}: by the shorter way (${step.x}, ${step.y})`);
  }
  // A phone: the switch at the left edge, the room's corner far below it.
  assert.deepEqual(roomNameStep({ left: 19, top: 400, right: 62, bottom: 418 }, { left: 8, top: 209, right: 130, bottom: 253 }), { x: 0, y: 0 });
  // No switch on the plan (Edit, a venue's Spaces): nothing moves.
  assert.deepEqual(roomNameStep({ left: 382, top: 229, right: 425, bottom: 247 }, null), { x: 0, y: 0 });
  // A room whose corner is at the frame's own corner: down is shorter than along the whole switch.
  assert.deepEqual(roomNameStep({ left: 16, top: 215, right: 59, bottom: 233 }, { left: 8, top: 209, right: 130, bottom: 253 }), { x: 0, y: 44 });
});

test('2 · the editor measures the two and the name wears the step', () => {
  const ED = stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8'));
  assert.match(ED, /<div ref=\{lookToggleRef\}[^>]*data-plan-look-toggle=""/, 'the switch is measured');
  assert.match(ED, /ref=\{roomNameRef\}[\s\S]{0,400}data-seat-room-name=""/, 'the name is measured');
  assert.match(ED, /roomNameStep\(\{[^}]*\}, over\.getBoundingClientRect\(\)\)/);
  assert.match(ED, /style=\{roomNameAt\.x \|\| roomNameAt\.y \? \{ transform: `translate\(\$\{roomNameAt\.x\}px, \$\{roomNameAt\.y\}px\)` \} : undefined\}/, 'the name wears the step');
  assert.match(ED, /absolute left-2 top-1\.5 z-\[6\][^"]*" *\n? *style=/, 'its corner is still the room\'s top left');
});
