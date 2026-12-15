/**
 * GUARD — A PHOTO UPLOADED FOR THE COUNTDOWN VIDEO COSTS 1 PAPIC CREDIT; EVERY OTHER HAND UPLOAD KEEPS THE UPLOAD PRICE
 * (owner, 8 Dec 2026, asked "1 credit or 3": "1 credit" — a named exception to the 2026-10-26 ×3 rule; since the owner's
 * 14 Dec 2026 ruling the upload price is ×1, so both cost 1 and the exception is kept as written):
 *
 *   1 · a countdown upload spends exactly `PAPIC_COUNTDOWN_PHOTO_COST` (1); a library hand upload the upload price;
 *   2 · only a hand-added upload in a seat's `countdown/` folder becomes 'countdown' — a camera shot, a library upload,
 *       another folder and a clip are never discounted;
 *   3 · the record prices through the ONE countdown step (`papicCountdownPrice`) after the shipped split; the presign
 *       refuses a countdown upload it cannot check and puts the file in the folder the record prices by;
 *   4 · the spend and the photo row stay one atomic RPC: the countdown door records through `recordSeatCapture` and
 *       never writes `papic_photos` or reserves credits itself;
 *   5 · a gallery / library pick spends 0: the countdown never uploads a photo already in its list or on Setnayan;
 *   6 · the spend is said before anything is sent; an unreadable balance is an error line, never "0" and never "free";
 *   7 · the price cap holds at 60 when two uploads land together at photo 59 (controller follow-up, 10 Dec 2026):
 *       ranked after the write, exactly one of them pays the difference to the price without the countdown.
 *
 * Each property was sabotaged once and seen red before this shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import {
  isPapicCountdownKey,
  PAPIC_COUNTDOWN_PHOTO_COST,
  PAPIC_UPLOAD_MULTIPLIER,
  papicCaptureCost,
  papicClipCostFloor,
  papicCountdownPrice,
} from './papic-cameras-pure';
import { PAPIC_UPLOADS_CAMERA_INDEX, papicSeatCaptureSource } from './papic-cameras';
import { countdownCreditsLine, countdownOverflowCharge, countdownPhotoCost, countdownSpend } from './countdown-video-credits';
import { COUNTDOWN_PHOTOS_ASKED } from './countdown-video';
import { countdownRefAllowed } from './countdown-video-photos';

const WEB = join(__dirname, '..');
const code = (p: string) => readFileSync(join(WEB, p), 'utf8');
const EV = '11111111-1111-4111-8111-111111111111';
const SEAT = '22222222-2222-4222-8222-222222222222';
const HOST_SEAT_INDEX = PAPIC_UPLOADS_CAMERA_INDEX; // a host camera's seat (the host block's first)
const COUNTDOWN_KEY = `r2://setnayan-media/papic/event-${EV}/seat-${SEAT}/countdown/1b2-countdown-1.jpg`;
const LIBRARY_KEY = `r2://setnayan-media/papic/event-${EV}/seat-${SEAT}/1b2-upload-1.jpg`;

/** What the record seam charges, exactly as `recordSeatCapture` composes it. */
const charge = (seatIndex: number | null, addedByHand: boolean, key: string, kind: 'photo' | 'clip' = 'photo', ms: number | null = null) =>
  papicCountdownPrice(papicCaptureCost(kind, ms, papicSeatCaptureSource(seatIndex, addedByHand)), kind, addedByHand, key);

test('1 · a countdown upload spends exactly 1; a library hand upload spends the upload price', () => {
  assert.equal(PAPIC_COUNTDOWN_PHOTO_COST, 1, 'the owner said "1 credit"');
  // 🔁 RE-AIMED ON PURPOSE 14 Dec 2026 (owner: an added photo costs 1 credit, the same as a camera shot): ×3 → ×1.
  assert.equal(PAPIC_UPLOAD_MULTIPLIER, 1, 'every other hand upload costs the camera price (owner 14 Dec 2026)');
  assert.equal(charge(HOST_SEAT_INDEX, true, COUNTDOWN_KEY), 1, 'a countdown photo is not 1 credit');
  assert.equal(charge(HOST_SEAT_INDEX, true, LIBRARY_KEY), papicCaptureCost('photo', null, 'upload'), 'a library hand upload lost the upload price');
  assert.equal(papicCaptureCost('photo', null, 'upload'), papicCaptureCost('photo', null, 'camera'));
  assert.equal(countdownPhotoCost(), PAPIC_COUNTDOWN_PHOTO_COST);
});

test('2 · only a hand-added upload in a countdown folder is discounted — never a camera shot, a clip or another folder', () => {
  assert.equal(charge(HOST_SEAT_INDEX, false, COUNTDOWN_KEY), papicCaptureCost('photo', null, 'camera'), 'a live shot became a countdown price');
  // The step itself, on prices it must leave alone (a camera photo and a countdown photo both cost 1 today, so these
  // ask the step with a dearer price): never for a live shot, a clip or another folder — and it never raises a price.
  assert.equal(papicCountdownPrice(7, 'photo', false, COUNTDOWN_KEY), 7, 'a live shot in the countdown folder was re-priced');
  assert.equal(papicCountdownPrice(7, 'clip', true, COUNTDOWN_KEY), 7, 'a clip in the countdown folder was re-priced');
  assert.equal(papicCountdownPrice(7, 'photo', true, LIBRARY_KEY), 7, 'a library upload was re-priced');
  assert.equal(papicCountdownPrice(7, 'photo', true, COUNTDOWN_KEY), PAPIC_COUNTDOWN_PHOTO_COST);
  assert.equal(papicCountdownPrice(0, 'photo', true, COUNTDOWN_KEY), 0, 'the countdown step raised a price');
  assert.equal(charge(HOST_SEAT_INDEX, false, COUNTDOWN_KEY, 'clip', 2_000), papicCaptureCost('clip', 2_000, 'camera'), 'a live clip was charged as an upload');
  for (const seat of [1, 100, 200, null]) {
    assert.equal(charge(seat, true, COUNTDOWN_KEY), papicCaptureCost('photo', null, 'camera'), `a non-host seat ${seat} changed price`);
  }
  // A clip on the countdown source keeps × the multiplier (a clip is never a countdown upload).
  assert.equal(charge(HOST_SEAT_INDEX, true, COUNTDOWN_KEY, 'clip', 2_000), papicCaptureCost('clip', 2_000, 'upload'));
  assert.equal(papicClipCostFloor('countdown'), papicClipCostFloor('upload'));
  for (const k of [
    `papic/event-${EV}/seat-${SEAT}/countdown/a.jpg`,
    `r2://setnayan-media/papic/event-${EV}/seat-${SEAT}/countdown/a.jpg`,
  ]) assert.ok(isPapicCountdownKey(k), k);
  for (const k of [
    `papic/event-${EV}/seat-${SEAT}/a.jpg`,
    `papic/event-${EV}/seat-${SEAT}/countdown/deeper/a.jpg`,
    `papic/event-${EV}/countdown/a.jpg`,
    `events/${EV}/countdown-photos/a.jpg`,
    `papic/event-${EV}/seat-${SEAT}/countdownx/a.jpg`,
  ]) assert.ok(!isPapicCountdownKey(k), k);
});

/** The repo's one comment stripper (lib/strip-comments.ts), so prose about a construct is never matched as it. */
const strip = stripComments;

test('3 · the record prices through the one countdown step; the presign checks the countdown and picks the folder', () => {
  const record = strip(code('app/papic/actions.ts'));
  // The shipped split stays first and word for word (the-sheet-and-the-server-share-one-ladder pins it); the countdown
  // price is one step after it, on the price it gave.
  assert.match(
    record,
    // 📅 The split is asked ONCE (owner 13 Dec 2026: the window gate reads it too) as `captureSource`, held below.
    /captureSource,\s*\);\s*const priceWithoutCountdown = meterCost;\s*meterCost = papicCountdownPrice\(meterCost, kind === 'clip' \? 'clip' : 'photo', addedByHand === true, cleanKey\);/,
    'the record step no longer prices a countdown photo through papicCountdownPrice',
  );
  assert.match(
    record,
    /const captureSource = papicSeatCaptureSource\(typeof seat\.seat_index === 'number' \? seat\.seat_index : null, addedByHand === true\);/,
    'the price no longer comes from the one live / hand-added split',
  );
  const presign = strip(code('app/api/upload/route.ts'));
  const branch = presign.slice(presign.indexOf("body.papicFor === 'countdown'"));
  assert.ok(presign.includes("body.papicFor === 'countdown'"), 'the presign no longer reads the countdown word');
  assert.match(branch, /captureSource !== 'upload' \|\| cameraKind !== 'photo'/, 'a camera shot or a clip can ask for the countdown price');
  // Controller review of #8846 (9 Dec 2026): open AND room left (≤ COUNTDOWN_PHOTOS_ASKED per event, counted from what was
  // charged) — asked at the presign AND again where the price is spent, failing closed.
  assert.match(branch, /await countdownPricedUploadAllowed\(seat\.event_id as string\)/, 'the presign stopped checking the countdown is open and has room');
  assert.match(branch, /code: 'countdown_full'/, 'a full countdown is not refused at the presign');
  assert.match(
    record,
    /meterCost = papicCountdownPrice\([^)]*\);[\s\S]{0,600}if \(addedByHand === true && kind !== 'clip' && isPapicCountdownKey\(cleanKey\)\) \{\s*const room = await countdownPricedUploadAllowed\(seat\.event_id as string\);\s*if \(room !== 'open'\)/,
    'the record step spends the countdown price without asking again whether there is room',
  );
  assert.match(branch, /open !== 'open'/);
  assert.match(branch, /countdownUpload = true;\s*cost = papicCaptureCost\(cameraKind, null, 'countdown'\);/, 'the presign gate stopped pricing a countdown photo by its own source');
  assert.match(presign, /seat-\$\{seat\.seat_id\}\$\{countdownUpload \? `\/\$\{PAPIC_COUNTDOWN_FOLDER\}` : ''\}/, 'the countdown file is not put in the folder the record prices by');
  assert.match(code('lib/upload-send.ts'), /\.\.\.\(job\.papicFor === 'countdown' \? \{ papicFor: 'countdown' \} : \{\}\)/);
});

test('4 · the spend and the row stay one atomic RPC — the countdown door only records through recordSeatCapture', () => {
  const door = strip(code('app/dashboard/[eventId]/memories/countdown/_components/countdown-upload.tsx'));
  assert.match(door, /papicSeatToken: tokenRef\.current \?\? '', papicAdded: true, papicFor: 'countdown'/);
  assert.match(door, /recordSeatCapture\(tokenRef\.current \?\? '', ref, 'photo', undefined, undefined, undefined, takenMs, undefined, true\)/);
  assert.doesNotMatch(door, /papic_photos|papic_record_seat_capture|papic_reserve_capture_split|createAdminClient/, 'the countdown door writes or spends on its own');
  // A photo reaches the countdown only after its record succeeded (no row → no countdown photo, no orphan in the list).
  const go = door.slice(door.indexOf('const go = async'));
  // (A photo the couple already has joins for free through the library's own ref — lib/countdown-video-dupes.test.ts.)
  assert.ok(go.indexOf('const res = await record(') < go.indexOf('onAdded({ ref: sent.ref'), 'an uploaded photo is added before its credit was spent');
  assert.match(go, /if \(!res\.ok\) \{[\s\S]*?continue;\s*\}/, 'a refused record still reaches the countdown');
});

test('5 · picks from photos already on Setnayan cost nothing — only a NEW pick reaches the spend', () => {
  // The free sources stay allowed refs (the save path), and the maker never sends them through the uploader.
  assert.ok(countdownRefAllowed(`r2://setnayan-media/editorial/${EV}/gallery/a.jpg`, EV, []));
  assert.ok(countdownRefAllowed(LIBRARY_KEY, EV, []), 'a Papic library photo cannot be used for free');
  const maker = strip(code('app/dashboard/[eventId]/memories/countdown/_components/countdown-maker.tsx'));
  assert.equal((maker.match(/<CountdownUpload\b/g) ?? []).length, 1, 'a second upload door appeared');
  assert.doesNotMatch(maker, /<FileUpload\b/, 'the free, unmetered upload came back');
  assert.equal(countdownSpend(0, 940).cost, 0);
});

test('6 · the spend is said first; a balance that could not be read is never 0 or free', () => {
  assert.equal(countdownSpend(12, 940).line, 'Adding 12 photos uses 12 of your 940 Papic credits.');
  assert.deepEqual(countdownSpend(1, 940).ok, true);
  const short = countdownSpend(12, 5);
  assert.equal(short.ok, false);
  assert.equal(short.line, 'These 12 photos need 12 Papic credits. You have 5. Nothing was uploaded.');
  for (const s of [countdownSpend(12, null), { line: countdownCreditsLine(null) }]) {
    assert.match(s.line, /couldn’t check/i, 'an unread balance is not said as unread');
    assert.doesNotMatch(s.line, /\b0\b|You have \d|of your \d/, `an unread balance read as a number: ${s.line}`);
  }
  assert.doesNotMatch(countdownSpend(12, null).line, /free/i, 'an unread balance read as free');
  assert.ok(countdownSpend(12, null).ok, 'an unread balance blocks the couple — the server still decides each photo');
  assert.match(countdownCreditsLine(0), /You have 0\./, 'a real zero is said as zero');
});

test('7 · two uploads landing together at photo 59: exactly one pays the difference, never both, never none', () => {
  const shipped = papicCaptureCost('photo', null, papicSeatCaptureSource(HOST_SEAT_INDEX, true));
  const cheap = countdownPhotoCost();
  assert.ok(shipped >= cheap, 'the countdown price rose above the hand-upload price');
  // Since 14 Dec 2026 a hand-added photo costs what a countdown photo costs (×1), so today the cap charges nothing. The
  // mechanism is kept untouched, so it is played at a dearer stand-in price — no shipped price is typed here.
  assert.equal(countdownOverflowCharge({ rank: COUNTDOWN_PHOTOS_ASKED + 1, fullCost: shipped, chargedCost: cheap }), shipped - cheap);
  const full = cheap + 1;
  // Inside the cap nothing more is charged; past it, the difference; a rank that could not be read charges nothing.
  assert.equal(countdownOverflowCharge({ rank: COUNTDOWN_PHOTOS_ASKED, fullCost: full, chargedCost: cheap }), 0);
  assert.equal(countdownOverflowCharge({ rank: COUNTDOWN_PHOTOS_ASKED + 1, fullCost: full, chargedCost: cheap }), full - cheap);
  assert.equal(countdownOverflowCharge({ rank: null, fullCost: full, chargedCost: cheap }), 0);

  // THE RACE, played out. 59 photos are recorded; two more both passed the before-the-spend count (59 < 60) and both
  // wrote their rows at the countdown price. Each then ranks ITSELF (oldest first by created_at, ties by photo id) — the
  // same rule `countdownPricedRank` asks of the database — and pays what `countdownOverflowCharge` says.
  type Row = { id: string; at: number };
  const earlier: Row[] = Array.from({ length: COUNTDOWN_PHOTOS_ASKED - 1 }, (_, i) => ({ id: `p${String(i).padStart(3, '0')}`, at: i }));
  const rankOf = (rows: Row[], me: Row) => rows.filter((r) => r.at < me.at || (r.at === me.at && r.id <= me.id)).length;
  for (const [a, b] of [
    [{ id: 'xa', at: 100 }, { id: 'xb', at: 101 }],
    [{ id: 'xb', at: 100 }, { id: 'xa', at: 100 }], // written in the same instant: the photo id decides
  ] as [Row, Row][]) {
    const all = [...earlier, a, b];
    const paid = [a, b].map((me) => countdownOverflowCharge({ rank: rankOf(all, me), fullCost: full, chargedCost: cheap }));
    assert.equal(paid.filter((x) => x > 0).length, 1, 'both or neither crossed the cap at the countdown price');
    assert.equal(paid.reduce((n, x) => n + x, 0), full - cheap);
  }
  // And a rank only grows as rows become visible: one that saw fewer rows never charges more than the truth.
  const a = { id: 'xa', at: 100 };
  assert.ok(rankOf([...earlier, a], a) <= rankOf([...earlier, a, { id: 'xb', at: 99 }], a));
});

test('7 · the record step asks the cap again AFTER the row exists, and books the difference through the one reserve', () => {
  const record = strip(code('app/papic/actions.ts'));
  // Set only for a countdown-priced photo, to the price it would have paid without the countdown.
  assert.match(record, /const priceWithoutCountdown = meterCost;\s*meterCost = papicCountdownPrice\(/);
  assert.match(record, /if \(room !== 'open'\) \{[\s\S]{0,200}?\}\s*if \(priceWithoutCountdown > meterCost\) countdownFullCost = priceWithoutCountdown;/);
  // After the record answered ok (the row exists), never before the spend.
  const after = record.indexOf('await settleCountdownOverflow({');
  assert.ok(after > record.indexOf("'papic_record_seat_capture'"), 'the cap is asked before the row exists');
  assert.ok(after > record.indexOf('insertedPhotoId = result.photo_id ?? null;'), 'the cap is asked before the row exists');
  assert.match(record, /if \(countdownFullCost !== null && insertedPhotoId\) \{\s*await settleCountdownOverflow\(\{\s*seatId: seat\.seat_id as string,\s*eventId: seat\.event_id as string,\s*photoId: insertedPhotoId,\s*fullCost: countdownFullCost,\s*chargedCost: meterCost,/);

  const server = strip(code('lib/countdown-video-upload.server.ts'));
  const settle = server.slice(server.indexOf('export async function settleCountdownOverflow('));
  assert.match(settle, /const rank = await countdownPricedRank\(args\.eventId, args\.photoId\);/);
  assert.match(settle, /countdownOverflowCharge\(\{ rank, fullCost: args\.fullCost, chargedCost: args\.chargedCost \}\)/);
  assert.match(settle, /createAdminClient\(\)\.rpc\('papic_reserve_capture_split', \{\s*p_seat_id: args\.seatId,\s*p_event_id: args\.eventId,\s*p_cost: extra,/);
  // The rank is the rule the race test above plays: oldest first by created_at, ties broken by photo id, counts only.
  const rank = server.slice(server.indexOf('export async function countdownPricedRank('), server.indexOf('export type CountdownOverflowOutcome'));
  assert.match(rank, /priced\(\)\.lt\('created_at', at\)/);
  assert.match(rank, /priced\(\)\.eq\('created_at', at\)\.lte\('photo_id', photoId\)/);
  assert.match(rank, /\.select\('photo_id', \{ count: 'exact', head: true \}\)/);
  assert.match(rank, /return before\.count \+ tied\.count;/);
});
