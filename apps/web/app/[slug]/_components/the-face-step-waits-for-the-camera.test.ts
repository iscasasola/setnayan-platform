/**
 * THE FACE STEP WAITS FOR THE CAMERA — owner, 2026-09-21:
 *   "so many text. we want the event hub to be minimalist"
 *   "should be a pop up on their first click on the camera"
 *   "not a static widget on event hub"
 *
 * ⚖ AMENDED 13 Dec 2026 (owner, after a real bridal shower: "there are so many
 * steps before we can access the camera … Too many buttons to press"): the
 * face step NO LONGER pops when the terms are accepted. One press opens the
 * camera; the face step starts only from the in-camera chip (or Me → Face
 * tagging), and the chip's ✕ is remembered on the phone.
 *
 * Properties, each executed against the source:
 *   1. no guest page mounts the face card as a static block;
 *   2. accepting the terms opens the camera, not the face step;
 *   3. the face step opens only from the chip, for a guest who still needs it;
 *   4. it stays SKIPPABLE and is never a condition of the camera — biometric
 *      consent under RA 10173 must be freely given.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const CAMERA = 'app/papic/guest/_components/papic-guest-capture.tsx';

test('no guest page mounts the face card as a static block', () => {
  const root = join(WEB, 'app', '[slug]');
  const offenders: string[] = [];
  let scanned = 0;
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx$/.test(name) && !/\.test\./.test(name) && name !== 'day-of-face-enroll.tsx') {
        scanned += 1;
        if (/<DayOfFaceEnroll\b/.test(stripComments(readFileSync(full, 'utf8')))) {
          offenders.push(full.slice(WEB.length + 1));
        }
      }
    }
  };
  walk(root);
  assert.ok(scanned >= 100, `the sweep read only ${scanned} files — it is not sweeping`);
  // ⚖ ONE reasoned exception (owner 2026-09-30, the face-registration design,
  // frame D): Me → "Face tagging" opens the face screen — but only on a TAP,
  // never as a block on the page. Held to exactly that shape below.
  const ROW = 'app/[slug]/_components/face-tagging-row.tsx';
  const rest = offenders.filter((f) => f !== ROW);
  assert.deepEqual(rest, [], 'a guest page mounts the face card as a static widget');
  assert.match(read(ROW), /\{camera \? \(\s*<DayOfFaceEnroll/, 'Me’s face row mounts the face screen without a tap');
});

test('accepting the terms is followed by the face step ONCE — only for a guest who needs it and has not closed it (owner 13 Dec 2026)', () => {
  const src = read(CAMERA);
  const start = src.indexOf('const acceptTerms = useCallback(');
  assert.ok(start > 0, 'precondition: found the terms acceptance');
  const body = src.slice(start, src.indexOf('}, [acceptBusy', start));
  assert.match(body, /setAccepted\(true\)/, 'precondition: the press records the terms');
  assert.match(
    body,
    /if \(needsFaceEnroll && !enrolled && !promptDismissed\) setEnrolling\(true\)/,
    'the face step pops for a guest who does not need it, or who closed it on this phone',
  );
});

test('the face step opens from the terms press or the in-camera chip — nowhere else; its ✕ is remembered', () => {
  const src = read(CAMERA);
  const opens = [...src.matchAll(/setEnrolling\(true\)/g)].map((m) => m.index ?? -1);
  assert.equal(opens.length, 2, 'the face step opens from somewhere other than the terms press and the chip');
  const chipOpen = opens[1] ?? -1;
  const chip = src.lastIndexOf('{needsFaceEnroll && !enrolled && !promptDismissed ? (', chipOpen);
  assert.ok(chip > 0 && chipOpen - chip < 600, 'the second way into the face step is not the chip');
  assert.match(src, /papic:face-chip-dismissed:\$\{eventId\}/, 'the chip’s ✕ is not remembered per event');
  assert.match(src, /localStorage\.setItem\(faceChipDismissedKey\(eventId\), '1'\)/, 'the chip’s ✕ is forgotten on the next visit');
  assert.match(src, /onClick=\{dismissFaceChip\}/, 'the chip’s ✕ does not use the remembered dismissal');
});

test('the camera’s face step stays skippable', () => {
  const src = read(CAMERA);
  const mount = src.slice(src.indexOf('<DayOfFaceEnroll'));
  const props = mount.slice(0, mount.indexOf('/>'));
  assert.match(props, /onSkip=/, 'a guest can decline and still shoot — freely given');
});
