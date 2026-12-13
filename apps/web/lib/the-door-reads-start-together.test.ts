/**
 * ⚡ THE DOOR'S READS START TOGETHER (day-of hardening, 13 Dec 2026; first real wedding 18 Dec, 100–300 guests on
 * thin venue signal). Each round trip to the database is paid again on every scan, so two paths that asked
 * independent questions one after another now start them together:
 *
 *   · Check-in (`checkInGuest`): the membership read and the guest read start BESIDE the helper gate. The verdicts
 *     are still read in the old order (gate → door crew → desk part → the guest), so no refusal changes.
 *   · The guest's QR picture (`/api/guest/qr`): the event read starts beside the guest read (the session names the
 *     event, and the gate refuses a row from another event), and the owner's address and the look are asked together.
 *
 * Source-level on purpose, like `the-guest-page-starts-its-reads-together.test.ts`: the ordering is the fix, and a
 * later edit that puts an `await` back in front of a read is exactly what this must catch.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const CHECKIN = read('app/dashboard/[eventId]/guests/checkin/actions.ts');
const QR = read('app/api/guest/qr/route.ts');

function fnBody(src: string, head: string): string {
  const at = src.indexOf(head);
  assert.ok(at >= 0, `missing ${head}`);
  const next = src.indexOf('\nexport async function ', at + head.length);
  const nextLocal = src.indexOf('\nasync function ', at + head.length);
  const ends = [next, nextLocal].filter((n) => n > 0);
  return src.slice(at, ends.length ? Math.min(...ends) : undefined);
}

test('check-in starts the crew and guest reads before it waits on the helper gate', () => {
  const fn = fnBody(CHECKIN, 'export async function checkInGuest(');
  const reads = fn.indexOf('const ahead: DoorReadsAhead = { crew: readDoorCrew(eventId), guest: readDoorGuest(eventId, guestId) };');
  const gate = fn.indexOf("await limitedHelperRefusal(eventId, 'guest_list')");
  assert.ok(reads > 0, 'the reads are not started up front');
  assert.ok(gate > reads, 'the helper gate is awaited before the reads start');
  // Both ways through the gate hand the started reads on — neither asks them again.
  assert.equal((fn.match(/checkInAtTheDesk\(eventId, guestId, method, scannedAt, ahead\)/g) ?? []).length, 2);
  // An early refusal must not leave a rejected promise unobserved.
  assert.match(fn, /ahead\.crew\.catch\(\(\) => \{\}\);/);
  assert.match(fn, /ahead\.guest\.catch\(\(\) => \{\}\);/);
});

test('the desk reads the started answers in the old order: crew, then desk part, then the guest', () => {
  const fn = fnBody(CHECKIN, 'async function checkInAtTheDesk(');
  const crew = fn.indexOf('await doorCrewFrom(ahead.crew)');
  const part = fn.indexOf("await deskPartRefusal(eventId, user, 'guests')");
  const guest = fn.indexOf('await ahead.guest.catch(');
  const write = fn.indexOf(".from('guest_checkins')");
  assert.ok(crew > 0 && part > crew && guest > part && write > guest, 'the verdict order changed');
  // No second guest read sneaks back in.
  assert.doesNotMatch(fn, /\.from\('guests'\)/);
});

test('the QR picture reads the guest and the event together, then the owner and the look together', () => {
  const fn = fnBody(QR, 'export async function GET(');
  assert.match(fn, /await Promise\.all\(\[readQrGuest\(admin, session\), readQrEvent\(admin, session\.event_id\)\]\)/);
  assert.match(fn, /const \[ownerSlug, look\] = await Promise\.all\(\[\s*resolveEventOwnerSlug\(admin, event\.event_id\),\s*resolveEventQrLook\(admin, event\.event_id, event\),\s*\]\)/);
  // The event is only looked at after the gate said yes.
  assert.ok(fn.indexOf('decideGuestQrAccess(session, guest') < fn.indexOf('eventRead ?? '), 'the event is used before the gate');
  assert.doesNotMatch(fn, /\.from\('(?:events|guests)'\)/, 'a second, serial read is back');
});
