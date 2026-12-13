/**
 * 🔒 STANDING TABLES ARE NEVER SEATS (drawing `seat_plan_venue_parts_2026-12-05`, part 3: "excluded from seat counts,
 * Auto arrange, table cards, signs and the caterer sheet"). A standing table lives in `event_floor_plan.standing_tables`
 * — never in `event_tables`, which every seat count, table card, sign and the caterer sheet read. This holds the
 * other half: only the floor's own readers and the drawings may name the column. A new reader (a count, a card, a
 * caterer line) fails here and must say why it is allowed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..');
const ALLOWED = new Set([
  'lib/seat-plan-engine/venue-parts.ts', // the rules: obstacles, never a table
  'lib/seating.ts', // the floor read + Auto arrange's zones (kept OFF them)
  'lib/venue-parts-3d.ts', // the 3D drawing
  'app/[slug]/venue/_lib/venue-scene-joins.server.ts', // the guest walk's floor join
  'app/dashboard/[eventId]/seating/_components/seating-editor.tsx', // the 2D Room step (Auto arrange keeps off them)
  'app/dev/guests-lab/lab-venue-parts.ts', // the dev lab's sample Cale-Ice floor (labs are exempt; it seats nobody)
  'lib/supplier-cocktail-room.ts', // the supplier's foyer: each piece drawn at its kind's size, a booth kept off it
  'app/vendor-dashboard/clients/[eventId]/cocktail/cocktail-editor.tsx', // the supplier's foyer editor draws them
  'lib/supplier-seat-plan.ts', // the supplier's read-only seat plan draws them through the A3's reader (drawn, never counted)
]);

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
}

test('only the floor’s own readers name standing_tables — no count, card, sign or caterer line', () => {
  const files: string[] = [];
  walk(join(ROOT, 'app'), files);
  walk(join(ROOT, 'lib'), files);
  const readers = files
    .filter((f) => /\bstanding_tables\b/.test(readFileSync(f, 'utf8')))
    .map((f) => relative(ROOT, f))
    .sort();
  const stray = readers.filter((r) => !ALLOWED.has(r));
  assert.deepEqual(stray, [], `a new reader of standing_tables — is it a seat count, card, sign or caterer line? ${stray.join(', ')}`);
});
