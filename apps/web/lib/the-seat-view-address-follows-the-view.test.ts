/**
 * the-seat-view-address-follows-the-view.test.ts — after switching 3D → 2D, the address says 2D.
 *
 * ── Why ─────────────────────────────────────────────────────────────────────
 * Live walk, 4 Dec 2026: the seat plan opened straight into 3D (`?gview=seats&seat=3d`) and switched to 2D still read
 * `seat=3d`, so a reload or a shared link reopened 3D. The switches wrote the address with
 * `replaceState(window.history.state, …)`. That state carries Next's `__NA` marker, so Next treats the write as its
 * own and does not update its router's URL. Leaving 3D then re-reads the plan (`router.refresh()`), and Next writes
 * back the URL it still holds. Owner: "fix this one". Settings (1 Dec) and Details hit the same fault earlier.
 *
 * ── What holds it ───────────────────────────────────────────────────────────
 * No address write on the Guests screen, the seat plan or its 3D room passes Next's own history state.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const APP = join(__dirname, '..', 'app', 'dashboard', '[eventId]');
const FILES = [
  join('guests', '_components', 'guests-screen.tsx'),
  join('seating', '_components', 'seating-editor.tsx'),
  join('seating', 'lab', '_components', 'seating-lab-3d.tsx'),
];

test('the seat plan and Guests write the address so Next hears it', () => {
  for (const f of FILES) {
    const src = stripComments(readFileSync(join(APP, f), 'utf8'));
    assert.doesNotMatch(src, /replaceState\(window\.history\.state/, `${f} writes the address with Next’s own state — a re-read puts the old view back`);
  }
  const ed = stripComments(readFileSync(join(APP, FILES[1]!), 'utf8'));
  assert.match(
    ed,
    /window\.history\.replaceState\(null, '', seatViewHref\(seat\)\);[\s\S]{0,200}router\.refresh\(\);/,
    'leaving 3D no longer writes the 2D address before it re-reads the plan',
  );
});
