/**
 * carmina-room-never-writes.test.ts — THE CARMINA 3D ROOM SHOWS, IT NEVER WRITES (seat plan step E; 27 Nov R8: "3D
 * presents, it does not edit"; drawing v8: "3D only shows: nothing here edits the plan").
 *
 * The room's Carmina pieces (`carmina-room.tsx` and `lib/seat-plan-carmina/*`) read the tables and looks they are
 * handed and draw them. So, read from the source:
 *   · no server action, no Supabase client, no seat-plan lock, no write verb;
 *   · the one network read is the baked figures, a GET of a static file (no method, no body);
 *   · no pointer, click or key handler — nothing in the room answers a press;
 *   · the shipped room mounts it once, and when it is on, TableMesh stops drawing the chairs and figures it replaced
 *     (a guest is never drawn twice).
 * SABOTAGES (2026-12-03, each run → red → restored): `import { assignGuest } from '@/app/dashboard/[eventId]/seating/actions'`
 * in carmina-room.tsx → RED · `onPointerDown={() => {}}` on the primitive → RED · `fetch(CARMINA_FIGS_URL, { method: 'POST' })`
 * → RED · the `carmina ? null :` before InstancedChairs removed → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..');
const read = (p: string) => stripComments(readFileSync(p, 'utf8'));
const LIB = join(WEB, 'lib', 'seat-plan-carmina');
const FILES: Array<[string, string]> = [
  ['carmina-room.tsx', read(join(HERE, 'carmina-room.tsx'))],
  ...readdirSync(LIB).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => [`lib/seat-plan-carmina/${f}`, read(join(LIB, f))] as [string, string]),
];
const ROOM = read(join(WEB, 'app', 'dashboard', '[eventId]', 'seating', 'lab', '_components', 'seating-lab-3d.tsx'));

test('the Carmina pieces import no action, no database client and take no lock', () => {
  assert.ok(FILES.length >= 4, 'the Carmina files moved — this guard is blind');
  for (const [f, src] of FILES) {
    assert.doesNotMatch(src, /from '[^']*\/actions'|from '@\/lib\/supabase|'use server'|useSeatingLock|lock\.acquire/, `${f} can write`);
    assert.doesNotMatch(src, /\b(insert|upsert|update|delete)\(|saveFloorPlan|assignGuest|updateTablePosition|saveSeatLook/, `${f} names a write`);
  }
});

test('its one network read is a GET of the baked figures', () => {
  const fetches = FILES.flatMap(([f, src]) => [...src.matchAll(/fetch\(([^)]*)\)/g)].map((m) => [f, m[1]!.trim()] as const));
  assert.deepEqual(fetches, [['lib/seat-plan-carmina/figs.ts', 'CARMINA_FIGS_URL']], 'a new request, or a request with a method or body');
  /* the hair set (3 Dec): three static pictures, read as images (a GET), nothing sent */
  const images = FILES.flatMap(([f, src]) => [...src.matchAll(/\.src = (\w+)/g)].map((m) => [f, m[1]!] as const));
  assert.deepEqual(images, [['lib/seat-plan-carmina/materials.ts', 'src']], 'a new image read');
  assert.match(FILES.find(([f]) => f.endsWith('materials.ts'))![1], /Promise\.all\(\[img\(url\.a\), img\(url\.b\), img\(url\.w\)\]\)/, 'the hair set reads only its own three pictures');
});

test('nothing in it answers a press', () => {
  for (const [f, src] of FILES) assert.doesNotMatch(src, /onPointer\w*=|onClick=|onDoubleClick=|onKey\w*=|addEventListener\('(pointer|click|key)/, `${f} answers a press`);
});

test('the room mounts it once, and then draws no second chair or figure', () => {
  assert.equal((ROOM.match(/<CarminaRoom\b/g) ?? []).length, 1, 'mounted once, for the whole room');
  assert.match(ROOM, /\{carmina \? null : \(\s*<InstancedChairs/, 'the kit chairs step out under the chiavari');
  assert.match(ROOM, /\{carmina \? null : serpGeo \?/, 'the plain table body steps out under the linen');
  /* one switch decides who draws a seated guest: the mannequin (Carmina room) or the old avatar (TableMesh), never both */
  assert.match(ROOM, /<CarminaRoom tables=\{carminaTables\} figures=\{SEAT_MANNEQUIN_READY\}/, 'the Carmina room does not follow the mannequin switch');
  assert.match(ROOM, /carminaFigures=\{carminaOn && SEAT_MANNEQUIN_READY\}/, 'the tables do not follow the mannequin switch');
  assert.match(ROOM, /if \(carminaFigures && tok\?\.spec && !isRemoved\) return null;/, 'a real guest is drawn once, by the Carmina room');
  assert.match(ROOM, /const instanceSeated = !carminaFigures &&/, 'the old instanced crowd stays empty under the mannequin');
});

test('the mannequin stays off until it is fixed (owner 2026-12-03): old avatars in the room, no look door on Me', () => {
  const look = read(join(WEB, 'lib', 'seat-plan-look.ts'));
  assert.match(look, /export const SEAT_MANNEQUIN_READY = false;/, 'the mannequin was switched on — only once the owner says it is fixed (then change this line)');
  const room = read(join(HERE, 'carmina-room.tsx'));
  assert.match(room, /if \(!figures\) return;\s*let live = true;\s*loadCarminaFigs\(\)/, 'the baked figures are fetched with the mannequin off');
  const hub = read(join(WEB, 'app', '[slug]', '_components', 'site-body.tsx'));
  assert.match(hub, /SEAT_MANNEQUIN_READY && pageStage === 'rsvp'/, 'the Choose your look door is drawn with the mannequin off');
});
