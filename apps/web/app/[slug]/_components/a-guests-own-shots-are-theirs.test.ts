/**
 * 📸 A GUEST'S OWN SHOTS: SAVED, AND TAKEN OFF MEMORY LANE — guest walk, 24 Dec 2026.
 *
 * Owner, 2026-09-02: a guest controls "the photos she SHOT and the photos she is TAGGED in — both". The action answered
 * for both; only the tagged photos drew its button. Beside it: a shot from a camera seat held as this guest could not be
 * saved, "See your photos" after the day showed none of theirs, and My shots drew Save white on near-white.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('each own shot says which lane it came by and whether it is on Memory lane', () => {
  const lib = read('lib/guest-live-gallery.ts');
  const own = lib.slice(lib.indexOf('export async function readOwnShots('));
  assert.match(own, /who\.guestId \? readGuestWallStates\(admin, eventId, who\.guestId, tiles\) : null/);
  assert.match(own, /sourceTable: r\.sourceTable,\s*wall: wallStates \? \(wallStates\.get\(wallTileKey\(r\.sourceTable, r\.id\)\) \?\? 'unknown'\) : \('off' as const\)/, 'a failed wall read hides the guest’s control');
});

test('the opened shot carries the same switch as a tagged photo, only where the guest is known', () => {
  const tile = read('app/[slug]/_components/your-shot-tile.tsx');
  assert.match(tile, /import \{ WallControl \} from '\.\/photos-of-you-gallery';/, 'a second copy of the switch');
  assert.match(tile, /\{wall \? \(\s*<WallControl/);
  assert.match(tile, /state=\{wallSaid \?\? wall\.state\}\s*onChanged=\{setWallSaid\}/, 'the button does not turn over when pressed');
  const gallery = read('app/[slug]/_components/your-shots-gallery.tsx');
  assert.match(gallery, /wall=\{wallEventId \? \{ eventId: wallEventId, sourceTable: s\.sourceTable, state: s\.wall \} : null\}/);
  const body = read('app/[slug]/_components/site-body.tsx');
  const mounts = body.match(/<YourShotsGallery\s+shots=\{guestOwnShots\}/g) ?? [];
  assert.ok(mounts.length > 0);
  assert.equal((body.match(/<YourShotsGallery\s+shots=\{guestOwnShots\}\s+wallEventId=\{event\.event_id\}/g) ?? []).length, mounts.length);
});

test('a shot is saved from the lane it came by, and that lane admits only its own guest', () => {
  assert.match(read('app/[slug]/_components/your-shots-gallery.tsx'), /&src=\$\{s\.sourceTable === 'papic_photos' \? 'seat' : 'guest'\}/);
  const route = read('app/papic/me/[token]/photo/route.ts');
  assert.match(route, /\.select\('photo_id, paparazzi_seats!inner\(guest_id\)'\)\s*\.eq\('event_id', eventId\)\s*\.eq\('paparazzi_seats\.guest_id', guestId\)\s*\.eq\('photo_id', id\)/, 'a seat photo opens for a guest who neither shot it nor is in it');
  assert.match(route, /if \(!tag && !own\) return NextResponse\.json\(\{ error: 'not_found' \}, \{ status: 404 \}\);/);
});

test('"See your photos" shows theirs once the camera is closed; My shots’ Save can be read', () => {
  const page = read('app/papic/me/[token]/page.tsx');
  const closed = page.slice(page.indexOf("gate.state !== 'open' && !chapter"));
  assert.match(closed.slice(0, closed.indexOf('</DoorShell>')), /<YourShotsGallery\s*shots=\{await getGuestOwnShots\(guest\.event_id, guest\.guest_id, OWN_SHOTS_SHOWN\)\}/);
  assert.match(read('app/papic/guest/_components/my-shots-sheet.tsx'), /<LightboxSaveButton url=\{viewing\.playUrl \?\? viewing\.url\} onPaper /);
  assert.match(read('app/_components/gallery/lightbox-save-button.tsx'), /onPaper \? 'bg-raised text-ink' : 'sn-gal-btn'/);
});

test('a privacy switch leaves the guest where they pressed it', () => {
  const src = read('app/[slug]/actions.ts');
  for (const name of ['setGuestScanTracking', 'setGuestFaceBlock']) {
    const at = src.indexOf(`export async function ${name}(`);
    const body = src.slice(at, src.indexOf('\n}\n', at));
    assert.ok(at > 0 && body.length > 200, name);
    assert.doesNotMatch(body, /\bredirect\(/, `${name} throws the guest to the page's first tab`);
    assert.match(body, /if \(ev\?\.slug\) revalidatePath\(publicEventPath\(ev\.slug\)\);/, `${name} leaves the old position on screen`);
  }
});
