import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  ASK_EVERY_MS,
  ASK_SLOWLY_AFTER_MS,
  ASK_SLOWLY_EVERY_MS,
  CLAIM_LASTS_MS,
  SETTING_UP_MS,
  cameraReturns,
  goodbyeIsFrom,
  pageLeavesOnPurpose,
  pageNameFor,
} from './panood-camera-returns';

const nothing = () => null;
function clock() {
  let t = 1_000;
  const c = cameraReturns(() => t);
  /** Look once a second for `ms`, as the page does, and count the questions. */
  const run = (ms: number, settingUp: (s: string) => number | null = nothing) => {
    let asked = 0;
    for (const end = t + ms; t < end; t += 1_000) asked += c.due(settingUp).length;
    return asked;
  };
  return { c, run, now: () => t, pass: (ms: number) => (t += ms) };
}

test('a screen asks back only a camera it had', () => {
  const { c, run } = clock();
  assert.equal(c.lost('cam0'), false);
  assert.equal(run(30_000), 0);
  c.connected('cam0');
  assert.equal(c.lost('cam0'), true);
  assert.deepEqual(c.due(nothing), ['cam0']);
});

test('every 3 s for a minute, then every 10 s, and it does not give up', () => {
  const { c, run } = clock();
  c.connected('cam0');
  c.lost('cam0');
  assert.equal(run(ASK_SLOWLY_AFTER_MS), ASK_SLOWLY_AFTER_MS / ASK_EVERY_MS);
  const slow = run(60 * 60_000);
  assert.ok(Math.abs(slow - (60 * 60_000) / ASK_SLOWLY_EVERY_MS) <= 1, `${slow} questions in an hour`);
});

test('it is over once the camera is back, and starts afresh at the next gap', () => {
  const { c, run } = clock();
  c.connected('cam0');
  c.lost('cam0');
  run(120_000);
  c.connected('cam0');
  assert.equal(c.asking(), false);
  assert.equal(run(30_000), 0);
  c.lost('cam0');
  assert.equal(run(9_000), 3);
});

test('a phone that left, or that another screen holds, is not asked back', () => {
  const { c, run } = clock();
  c.connected('cam0');
  c.lost('cam0');
  c.letGo('cam0');
  assert.equal(c.asking(), false);
  assert.equal(c.lost('cam0'), false);
  assert.equal(run(30_000), 0);
});

test('a camera taken off the list is not asked back, until it is listed again', () => {
  const { c, run } = clock();
  c.connected('cam0');
  c.connected('cam1');
  c.lost('cam0');
  c.lost('cam1');
  c.list(['cam1']);
  assert.deepEqual(c.due(nothing), ['cam1']);
  c.list([]);
  assert.equal(run(30_000), 0);
  c.list(['cam0', 'cam1']);
  assert.deepEqual(c.due(nothing), ['cam0', 'cam1']);
});

test('while one screen asks, a screen that never had the camera leaves the answer to it', () => {
  const { c, pass } = clock();
  assert.equal(c.mayAnswer('cam0'), true);
  c.otherAsks('cam0');
  assert.equal(c.mayAnswer('cam0'), false);
  assert.equal(c.mayAnswer('cam1'), true);
  pass(ASK_SLOWLY_EVERY_MS);
  assert.equal(c.mayAnswer('cam0'), false); // still claimed between two slow questions
  pass(CLAIM_LASTS_MS);
  assert.equal(c.mayAnswer('cam0'), true); // the asking screen is gone: it may be answered here
});

test('the screen that had the camera answers, whoever else asks', () => {
  const { c } = clock();
  c.connected('cam0');
  c.lost('cam0');
  c.otherAsks('cam0');
  assert.equal(c.mayAnswer('cam0'), true);
});

test('a connection being made is given its time before the next question', () => {
  const { c, run, now } = clock();
  c.connected('cam0');
  c.lost('cam0');
  const started = now();
  assert.equal(run(SETTING_UP_MS, () => started), 0);
  assert.equal(run(1_000, () => started), 1);
});

test('a phone that locks or goes to the background has not left', () => {
  assert.equal(pageLeavesOnPurpose({ kept: false, inFront: true }), true);
  assert.equal(pageLeavesOnPurpose({ kept: false, inFront: false }), false);
  assert.equal(pageLeavesOnPurpose({ kept: true, inFront: true }), false);
  assert.equal(pageLeavesOnPurpose({ kept: true, inFront: false }), false);
});

test('the tile says a camera is coming back, over its last picture', () => {
  const src = readFileSync(new URL('../app/panood/control/[eventId]/_components/camera-feeds.tsx', import.meta.url), 'utf8');
  const tile = src.slice(src.indexOf('export function ChannelVideo'));
  assert.match(tile, /\{comingBack \? \([\s\S]*role="status"[\s\S]*bg-ink [\s\S]*CAMERA_COMING_BACK_SMALL : CAMERA_COMING_BACK\}/);
  const page = readFileSync(new URL('../app/panood/control/[eventId]/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /<ChannelReady slot=/, 'the tile still says "Camera connected" while the camera is gone');
  assert.match(src, /track\.onunmute = /, 'a stream that went quiet and came back stays off the tile');
});

test('a goodbye ends a camera only when it comes from the page that holds it', async () => {
  const page = await pageNameFor('this-page');
  assert.equal(await goodbyeIsFrom(page, 'this-page'), true);
  assert.equal(await goodbyeIsFrom(page, 'another-phone'), false);
  assert.equal(await goodbyeIsFrom(await pageNameFor('the-page-after-it'), 'this-page'), false, 'a late goodbye');
  assert.equal(await goodbyeIsFrom(page, page), false, 'the name everybody heard is not the key');
  assert.equal(await goodbyeIsFrom(undefined, undefined), false);
  assert.equal(await goodbyeIsFrom(page, undefined), false);
});

test('the screen asks for that proof before it lets a camera go, and the phone says its key only at the end', () => {
  const src = readFileSync(new URL('./panood-webrtc.ts', import.meta.url), 'utf8');
  assert.match(src, /goodbyeIsFrom\(page, p\.key\)\.then\(\(itIs\) => \{\s+if \(itIs && !closed && pages\.get\(slot\) === page\) letGo\(slot\);/);
  assert.equal(src.match(/\{ slot, key \}/g)?.length, 2);
  assert.doesNotMatch(src, /rtc-offer', \{[^}]*key/);
});

test('a screen that starts to run the show may answer at once, whoever asked for the camera until now', () => {
  const { c, run } = clock();
  c.otherAsks('cam0');
  assert.equal(c.mayAnswer('cam0'), false);
  c.expect(['cam0']);
  assert.equal(c.mayAnswer('cam0'), true);
  assert.equal(run(9_000), 2, 'the first hello was just said; then every 3 s');
});

test('a phone whose screen hung up answers the next one at once, on its own connection’s word', () => {
  const src = readFileSync(new URL('./panood-webrtc.ts', import.meta.url), 'utf8');
  assert.match(src, /connectionState === 'connected' && !hungUp\) \{\s+askedInVainAt = Date\.now\(\);\s+return;/);
  assert.match(src, /pc !== mine \|\| transport\.state !== 'closed'\) return;\s+hungUp = true;\s+if \(Date\.now\(\) - askedInVainAt < ASKED_JUST_NOW_MS\) void startOffer\(\);/);
});

test('a screen that leaves hangs up, and asks its cameras back if it is here after all', () => {
  const src = readFileSync(new URL('./panood-webrtc.ts', import.meta.url), 'utf8');
  assert.match(src, /for \(const pc of pcs\.values\(\)\) pc\.close\(\);\s+setTimeout\(\(\) => \{\s+if \(closed\) return;[^\n]*\s+for \(const slot of pcs\.keys\(\)\) if \(returns\.lost\(slot\)\) onComingBack/);
});

test('an answer is taken only by the offer it is for', () => {
  const src = readFileSync(new URL('./panood-webrtc.ts', import.meta.url), 'utf8');
  assert.match(src, /send\('rtc-offer', \{ slot, page: await pageName, offerNo, sdp/);
  assert.match(src, /if \(p\.offerNo !== undefined && p\.offerNo !== offers\) return;/);
  assert.match(src, /if \(pcs\.get\(slot\) !== pc\) return;[^\n]*\s+send\('rtc-answer', \{ slot, offerNo, sdp/);
});
