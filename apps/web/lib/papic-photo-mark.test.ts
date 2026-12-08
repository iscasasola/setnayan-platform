/**
 * 🏷 THE MARK ON THE PHOTOS — owner 2026-10-24, final: *"Free: plain camera with a
 * small Setnayan mark on saved photos. Pro: their logo on the shutter, theme
 * colours, and their monogram on saved photos. No frames."*
 *
 *   1. free → the Setnayan mark; pro → the couple's monogram; pro with no
 *      monogram of their own → the Setnayan mark;
 *   2. the original is never in the marked tiers, and the only painter call is
 *      inside the copy-maker (`resizeTo`), reached only by the copies;
 *   3. the chip sits bottom-right, inside the picture, small;
 *   4. every camera mount asks the one resolver, with the Logo & QR part (the hub's inline mount is gone, 8 Dec 2026).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { MARKED_TIERS, markBox, papicMarkFor, SETNAYAN_PHOTO_MARK } from './papic-photo-mark';
import { photoMarkOfEvent } from './papic-photo-mark-of-event';
import { readCaptureSource } from '@/lib/papic-upload/capture-route-source.test-helper';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readCaptureSource(WEB, rel));

const ROW = {
  display_name: 'Ana & Ben',
  monogram_text: 'A&B',
  monogram_color: '#7A1F2B',
  monogram_custom_svg: null,
  monogram_uploaded_svg: null,
};

test('1 · free → the Setnayan mark, pro → their monogram, pro with none of their own → the Setnayan mark', () => {
  assert.deepEqual(papicMarkFor({ pro: false, monogramSvg: '<svg/>', monogramText: 'A&B' }), SETNAYAN_PHOTO_MARK);
  const pro = papicMarkFor({ pro: true, monogramSvg: null, monogramText: 'A&B', monogramInk: '#7A1F2B' });
  assert.equal(pro.kind, 'monogram');
  assert.equal(pro.kind === 'monogram' && pro.text, 'A&B');
  assert.deepEqual(papicMarkFor({ pro: true, monogramSvg: null, monogramText: '  ' }), SETNAYAN_PHOTO_MARK);
  // …through the one resolver both mounts call:
  assert.deepEqual(photoMarkOfEvent(ROW, false), SETNAYAN_PHOTO_MARK, 'a free event carries their monogram');
  assert.equal(photoMarkOfEvent(ROW, true).kind, 'monogram', 'a Pro event does not carry their monogram');
  assert.deepEqual(
    photoMarkOfEvent({ ...ROW, monogram_text: null }, true),
    SETNAYAN_PHOTO_MARK,
    'a name-derived "S" is not their monogram — fall back to the Setnayan mark',
  );
});

test('2 · the original is never marked', () => {
  assert.ok(!(MARKED_TIERS as readonly string[]).includes('original'), 'the original is a marked tier');
  assert.ok(!(MARKED_TIERS as readonly string[]).some((t) => t.startsWith('clip')), "a clip's own bytes are marked");
  const prepare = read('lib/papic-upload/prepare.ts');
  // The painter is called in exactly one place — the copy-maker — and only with a mark handed in.
  assert.equal((prepare.match(/paintMark\(/g) ?? []).length, 1);
  assert.match(prepare, /if \(mark\) await paintMark\(ctx, fit\.w, fit\.h, mark\)/);
  assert.match(prepare, /makePhotoPieces\(original: Blob, mark: PapicMark \| null = null\)/);
  assert.match(prepare, /makePoster\(poster: Blob, mark: PapicMark \| null = null\)/);
  // The develop step (it makes the ORIGINAL) never paints, and the shutter's face copy never carries a mark.
  assert.doesNotMatch(read('lib/papic-upload/develop.ts'), /paintMark|papic-photo-mark/);
  const cam = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.match(cam, /faceSource = await resizeTo\(canvas, 1280, 0\.85\);/, 'the face copy gained an argument');
  // The original is stored from the shutter's bytes, untouched.
  assert.match(read('lib/papic-upload/replayer.ts'), /await this\.putBlob\(shot, 'original', input\.primary\);/);
});

test('3 · small, bottom-right, inside the picture — on a phone tile and a display copy', () => {
  for (const [w, h] of [[320, 240], [1280, 960], [720, 1280]] as const) {
    const b = markBox(w, h, 1);
    assert.ok(b.x > w / 2 && b.y > h / 2, `${w}×${h}: not in the bottom-right`);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${w}×${h}: outside the picture`);
    assert.ok(b.h <= Math.max(14, Math.max(w, h) * 0.05), `${w}×${h}: not small`);
  }
});

test('4 · every camera mount asks the one resolver, with the Logo & QR part', () => {
  const page = read('app/papic/guest/page.tsx');
  assert.match(page, /cameraProFor\(admin, session\.event_id\)/);
  assert.match(read('lib/papic-photo-mark.server.ts'), /return eventHubPartActive\(admin, eventId, 'logo_qr'\)\.catch\(\(\) => false\);/);
  assert.match(page, /photoMarkOfEvent\(dressRow, pro\)/);
  assert.match(page, /photoMark=\{photoMark\}/);
  // ✂ The hub's loader builds no camera since #8907 review 1 — only the gate (`GuestPapicCamera = { open: true }`).
  assert.match(read('app/[slug]/_lib/types.ts'), /export type GuestPapicCamera = \{ open: true \};/, 'the hub\'s camera gate carries camera props again — the hub draws no camera');
  assert.doesNotMatch(read('app/[slug]/_lib/loaders.ts'), /photoMarkOfEvent\(/, 'the hub picks a camera mark again for a camera it does not draw');
  // ✂ the day template (owner-approved 8 Dec 2026, PLAN §6) took the hub's inline camera out — the Camera page is its one home.
  assert.equal(read('app/[slug]/_components/site-body.tsx').indexOf('<PapicGuestCapture'), -1, 'the hub mounts a camera again — it must pass photoMark too');
  // Every guest shot hands its mark to the queue (photo and clip).
  const cam = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.equal((cam.match(/ownerTag: shotOwner,\s*mark,/g) ?? []).length, 2);
  // 📷 …and the seat page (one camera, seat mode — owner 2026-11-22) asks the SAME resolver for the same dress.
  const seat = read('app/papic/seat/[token]/page.tsx');
  assert.match(seat, /cameraProFor\(admin, seat\.event_id as string\)/);
  assert.match(seat, /photoMark=\{photoMarkOfEvent\(dressRow, pro\)\}/);
  assert.match(seat, /tint: cameraDressTintOfEvent\(pro, dressRow\)/);
});

test('5 · every camera wears the SAME Pro dress — one entitlement, one tint rule (the hub draws no camera since 8 Dec 2026)', () => {
  const body = read('app/[slug]/_components/site-body.tsx');
  assert.equal(body.indexOf('<PapicGuestCapture'), -1, 'the hub mounts a camera again — it must wear cameraDressTintOfEvent too');
  const page = read('app/papic/guest/page.tsx');
  assert.match(page, /tint: cameraDressTintOfEvent\(pro, dressRow\)/);
});

test('6 · the SERVER’s fallback copies carry the same mark — and a failed read is the Setnayan mark, never none', () => {
  const route = read('app/api/papic/guest-capture/route.ts');
  assert.match(route, /const copiesMarked = body\.copies_marked === true;/);
  assert.match(route, /const needsMark = isClip \? !copiesMarked : true;/);
  assert.match(route, /generateClipThumb\(posterRef, 'papic_guest_captures', 'capture_id', captureId, \{ mark \}\)/);
  assert.match(route, /generatePhotoDerivatives\(r2Ref, 'papic_guest_captures', 'capture_id', captureId, \{ mark \}\)/);
  const der = read('lib/papic-derivatives.ts');
  // display · tile · thumb of a photo, and a clip's tile · thumb · display still.
  assert.equal((der.match(/toAvif\(bytes, (?:DISPLAY|TILE|THUMB)_LONG_EDGE, (?:DISPLAY|TILE|THUMB)_QUALITY, 4, mark\)/g) ?? []).length, 6);
  assert.match(der, /const displayKey = markedDisplayBuf \? encodeR2Ref\(bucket, displayObjKey\) : posterRef;/);
  const srv = read('lib/papic-photo-mark.server.ts');
  assert.equal((srv.match(/return SETNAYAN_PHOTO_MARK;/g) ?? []).length, 2, 'a failed read can leave the copy unmarked');
  // The phone tells the server whether ITS copies were marked.
  assert.match(read('lib/papic-upload/lanes.ts'), /if \(shot\.copiesMarked\) body\.copies_marked = true;/);
  const rp = read('lib/papic-upload/replayer.ts');
  assert.match(rp, /shot\.copiesMarked = !!pieces && !!shot\.mark;/);
  assert.match(rp, /shot\.copiesMarked = !!made && !!shot\.mark;/);
});

test('7 · the server’s mark is real ink: Setnayan and a lettered monogram both land bottom-right, nowhere else', async () => {
  const sharp = (await import('sharp')).default;
  const { markOverlaySvg } = await import('./papic-photo-mark-raster');
  for (const mark of [SETNAYAN_PHOTO_MARK, { kind: 'monogram' as const, svg: null, text: 'A&B', ink: '#7A1F2B' }]) {
    const W = 640;
    const H = 480;
    const overlay = markOverlaySvg(W, H, mark)!;
    assert.ok(overlay && !/<text\b|font-family/.test(overlay), 'the overlay asks for a font (flaky on Vercel)');
    const { data } = await sharp({ create: { width: W, height: H, channels: 3, background: '#808080' } })
      .composite([{ input: Buffer.from(overlay), top: 0, left: 0 }])
      .raw()
      .toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => data[(y * W + x) * 3]!;
    const box = markBox(W, H, 1);
    let changed = 0;
    for (let y = box.y; y < box.y + box.h; y++) for (let x = W - 1; x > W - 120; x--) if (at(x, y) !== 128) changed++;
    assert.ok(changed > 200, `${mark.kind}: no mark in the bottom-right`);
    assert.equal(at(10, 10), 128, `${mark.kind}: the mark spilled to the top-left`);
    assert.equal(at(W / 2, H / 2), 128, `${mark.kind}: the mark spilled over the middle`);
  }
});
