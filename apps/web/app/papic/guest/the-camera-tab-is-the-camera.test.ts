/**
 * 📷 THE CAMERA TAB IS THE CAMERA — full screen, ✕ to leave — and it is ONE
 * camera, the approved complete design, with a Pro dress.
 *
 * Owner, 2026-10-06 (still true): *"clicking this should not open a request to
 * open a camera, it should directly be the camera"* · *"camera is a full screen
 * feature"* · *"with an exit button"*. Owner, 2026-10-24 ("Okay build it", then
 * the final ruling): *"place this as a style template for the camera. remove the
 * other style template"* · *"Free: plain camera with a small Setnayan mark on
 * saved photos. Pro: their logo on the shutter, theme colours, and their
 * monogram on saved photos. No frames."* · "ok on no flash".
 * Prototype: `prototypes/papic_camera_complete_2026-10-24_fable.html`.
 *
 * RENDERED (`PapicGuestCapture`, terms accepted, opened from an Event Hub):
 *   1. standalone the camera fills the screen exactly (`h-[100dvh]`), ✕ back;
 *   2. FREE: the plain shutter, white corners, no logo — even when handed one;
 *   3. PRO: the logo on a white shutter, the corners in the theme's colour;
 *   4. the Challenges are the one panel (the chips look is retired);
 *   5. embedded in the Event Hub it keeps the page's frame (min-h-screen);
 *   8. the complete camera's pieces: grid · Selfie⇄Main · .5/1/2× · Photo⇄Snippet ·
 *      My shots IN PLACE · Tag beside the shutter · one-line share · Ready chip;
 * and read as source:
 *   6. the bar's Camera goes straight to the camera page, no bar on it, and the
 *      page reads Pro from the Logo & QR part — there is no look to read;
 *   7. there is no flash or torch control anywhere in the camera.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only' || request.endsWith('.css')) return {};
    return load.call(this, request, ...rest);
  };
}

const WEB = join(__dirname, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const BRAND = '#7A1F2B';

async function camera(
  dress: { pro: boolean; tint: string; logo: React.ReactNode } | null,
  extra: Record<string, unknown> = {},
) {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PapicGuestCapture } = await import('./_components/papic-guest-capture');
  return renderToStaticMarkup(
    React.createElement(PapicGuestCapture, {
      guestName: 'Ana',
      eventName: 'Ana & Ben',
      eventId: 'e-1',
      initialRemaining: 20,
      total: 20,
      termsAccepted: true,
      capApplies: false,
      sponsorShare: false,
      eventStyle: 'orig' as never,
      faceMode: 'mode_b' as never,
      embedded: false,
      exitTo: { slug: 'ana-ben', tab: 'live' },
      dress,
      ...extra,
    } as never),
  );
}
const LOGO = React.createElement('span', { 'data-test-logo': '' }, 'A&B');
const corners = (html: string) => html.slice(html.indexOf('data-focus-corners'), html.indexOf('data-focus-corners') + 900);

test('1 · standalone the camera fills the screen, and ✕ goes back to the tab it came from', async () => {
  const html = await camera(null);
  const main = /<main\b[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(main, /h-\[100dvh\]/, 'the camera is not full screen');
  assert.match(main, /overflow-hidden/);
  assert.match(html, /data-camera-exit=""[^>]*href="\/ana-ben\?tab=live"|href="\/ana-ben\?tab=live"[^>]*data-camera-exit/, 'no ✕ back to the Event Hub tab');
  assert.match(html, /aria-label="Close the camera"/);
});

test('2 · FREE is the plain camera: plain shutter, white corners, no logo — even when handed one', async () => {
  for (const dress of [null, { pro: false, tint: '#FFFFFF', logo: LOGO }]) {
    const html = await camera(dress);
    assert.match(html, /data-camera-dress="free"/);
    assert.doesNotMatch(html, /data-test-logo|data-shutter-logo/, 'a free camera draws a logo');
    assert.match(html, /data-shutter="free"[^>]*class="[^"]*border-cream\/80/, 'the free shutter is not the plain one');
    assert.equal((corners(html).match(/border-color:#FFFFFF/g) ?? []).length, 4, 'the corners are not white');
  }
});

test('3 · PRO: the logo behind the aperture’s glass blades (one shutter for every event), the corners in the theme’s colour', async () => {
  const BRAND = '#7A1F2B';
  const html = await camera({ pro: true, tint: BRAND, logo: LOGO });
  assert.match(html, /data-camera-dress="pro"/);
  // Owner 14 Dec 2026: the same shutter as a free event, the logo its background under six glass blades — never instead.
  assert.match(html, /data-shutter="pro"[^>]*class="[^"]*border-cream\/80/);
  assert.match(html, /data-shutter-iris=""[^]*data-shutter-logo=""[^]*data-test-logo/, 'no logo on the aperture');
  // The clear logo and its frosted copy in each of the 7 blade pieces, plus Lift-off's snippet silhouette and tag coin.
  assert.equal((html.match(/data-test-logo/g) ?? []).length, 10, 'not the clear logo, its frosted blade copies, the silhouette and the coin');
  assert.equal((corners(html).match(new RegExp(`border-color:${BRAND}`, 'g')) ?? []).length, 4, 'the corners are not the theme colour');
  const { cameraDressTint } = await import('@/lib/camera-dress');
  assert.equal(cameraDressTint(true, BRAND), BRAND);
  assert.equal(cameraDressTint(false, BRAND), '#FFFFFF', 'a free camera wears the theme colour');
  assert.equal(cameraDressTint(true, 'not-a-colour'), '#FFFFFF');
});

test('4 · the Challenges pill sits in the top bar and opens the board; a live challenge locks the camera (approved 2026-12-05)', () => {
  const src = read('app/papic/guest/_components/papic-guest-capture.tsx');
  // ✕ · Challenges · settings — the top bar (prototype `papic_challenges_fun_2026-12-05_fable.html` v10).
  const exit = src.indexOf('data-camera-exit=""');
  const pill = src.indexOf('<ChallengesPill c={challenges} />');
  const settings = src.indexOf('aria-label="Camera settings"');
  const shutter = src.indexOf('onPointerDown={tagging ? undefined : onShutterDown}');
  assert.ok(exit > 0 && pill > exit && settings > pill && shutter > settings, 'the top bar is not ✕ · Challenges · settings, above the shutter');
  assert.doesNotMatch(src, /<PapicChallengePanel\b|PapicChallengePanel|ChallengeFollowUp|<ChallengePill\b/, 'the old pill or the line under the shutter is back');
  assert.match(src, /<ChallengeBanner c=\{challenges\} \/>/, 'no LIVE banner over the picture');
  assert.match(src, /<ChallengeBoard c=\{challenges\} \/>/, 'no board');
  assert.match(src, /<ChallengeWin\b/, 'no win card');
  // 🔒 The live challenge sets and holds the mode and the clip length; only cancel unlocks.
  assert.match(src, /const clipLimitMs = lockedNeed\?\.kind === 'clip' \? lockedNeed\.seconds \* 1000 : MAX_CLIP_MS;/);
  assert.match(src, /stopTimerRef\.current = setTimeout\(\(\) => stopRecording\(\), stopAsked \? Math\.min\(MIN_CLIP_MS, limit\) : limit\);/, 'a challenge clip does not stop at its length');
  assert.match(src, /if \(lockedKind\) \{\s*if \(\(lockedKind === 'clip' \? 'snippet' : 'photo'\) !== m\) setNope/, 'the mode can be changed while a challenge is live');
  // 📳 A tick with every photo; the last three seconds buzz on Android only (no iOS path).
  assert.match(src, /haptic\('select'\);\s*const won = challengesRef\.current\.shot\('photo', clientCaptureId\)/);
  assert.match(src, /haptic\('select', \{ iosSwitch: false \}\)/);
  const panel = read('app/papic/guest/_components/papic-challenge-panel.tsx');
  // The shipped data and actions only.
  assert.match(panel, /fetch\('\/api\/papic\/guest-missions'/);
  assert.match(panel, /fetch\('\/api\/papic\/guest-complete-mission'/);
  assert.match(panel, /fetch\('\/api\/papic\/guest-mission-consent'/);
  // Nothing the panel did is lost: retake, cancel, the per-photo ask, its §16 withdrawal, the reward.
  assert.match(panel, /c\.arm\(m, m\.completed\)/);
  assert.match(panel, /aria-label="Cancel the challenge"/);
  assert.match(panel, /Booth photos/, 'the share can no longer be withdrawn any time');
  assert.match(panel, /consentToShare: false/, 'a completion no longer resets sharing to private');
  assert.match(panel, /Share this photo with \$\{vendor\}\?/);
  assert.match(panel, /Private by default\. The host gets your photos either way\./);
  assert.match(read('app/papic/guest/_components/story-door.tsx'), /You earned a Story/);
  assert.match(panel, /Pick one\. Your next shot plays it\./);
});

test('4b · a challenge travels with its shot, and the Story’s door stays in the camera without a signal', async () => {
  const src = read('app/papic/guest/_components/papic-guest-capture.tsx');
  // Asked BEFORE the shutter's own `shot`, and handed to the phone's queue with the photo and with the clip.
  assert.match(src, /const missionId = challengesRef\.current\.plays\('photo'\);[\s\S]{0,260}const won = challengesRef\.current\.shot\('photo'/);
  assert.match(src, /primary: blob,\s*missionId: meta\.missionId,/);
  assert.match(src, /primary: clip,[\s\S]{0,160}missionId: challengesRef\.current\.plays\('clip'\),/);
  assert.match(src, /\.recorded\(e\.shot\.id, b\.captureId, b\.missionDone === true\)/);
  const panel = read('app/papic/guest/_components/papic-challenge-panel.tsx');
  assert.match(panel, /if \(counted\) void refresh\(\);\s*else if \(target\) void post\(target, captureId\);/, 'a counted challenge is told twice');
  assert.match(panel, /It counts when your/);
  assert.doesNotMatch(panel, /<a href=\{storyHref\}/, 'the Story door leaves the camera without asking');
  const { storyPressMayLeave, STORY_WAITS_MS } = await import('./_components/story-door');
  const asked: number[] = [];
  const answers = (yes: boolean) => async (ms: number) => (asked.push(ms), yes);
  assert.equal(await storyPressMayLeave(false, answers(true)), false);
  assert.deepEqual(asked, [], 'an offline phone is answered at once');
  assert.equal(await storyPressMayLeave(true, answers(false)), false);
  assert.equal(await storyPressMayLeave(true, answers(true)), true);
  assert.deepEqual(asked, [STORY_WAITS_MS, STORY_WAITS_MS]);
});

test('4c · the guest lane counts the challenge after the row exists, in all three ways a record succeeds', () => {
  const lane = read('lib/papic-upload/guest-lane.server.ts');
  const record = lane.slice(lane.indexOf('async function handleRecord('), lane.indexOf('async function afterVisible('));
  assert.equal(record.match(/\.\.\.\(await missionAnswer\(session, admin, body, (?:prior\.capture_id|captureId)\)\)/g)?.length, 3);
  assert.match(lane, /const missionId = readMissionId\(body\.mission_id\);\s*if \(!missionId \|\| !captureId\) return \{\};/);
});

test('5 · embedded in the Event Hub the camera keeps the page’s frame', async () => {
  const html = await camera(null, { embedded: true, exitTo: null });
  assert.match(/<main\b[^>]*>/.exec(html)?.[0] ?? '', /min-h-screen/);
  assert.doesNotMatch(/<main\b[^>]*>/.exec(html)?.[0] ?? '', /h-\[100dvh\]/);
});

test('6 · the bar’s Camera opens the camera page itself — no bar on it — and Pro is the Logo & QR part', () => {
  const body = read('app/[slug]/_components/site-body.tsx');
  // One address since 2026-10-14 (`guestCameraHref`): the bar's Camera and the early Gallery share it.
  assert.match(body, /const guestCameraHref = papicGuest\s*\?\s*`\/papic\/me\/\$\{encodeURIComponent\(guest\.qr_token\)\}\/session\?next=guest&from=/);
  assert.match(body, /camera: guestCameraHref,/);
  assert.match(body, /: hostCameraOpen\s*\?\s*`\/papic\/guest\?from=\$\{event\.slug\}`/);
  const page = read('app/papic/guest/page.tsx');
  assert.doesNotMatch(page, /GuestHubBar|SiteMenuBar|HubShell|SiteFooter|<footer/, 'the camera page draws a guest bar, menu or footer');
  assert.match(page, /dress=\{cameraDress\}/);
  assert.match(page, /cameraProFor\(admin, session\.event_id\)/);
  assert.match(read('lib/papic-photo-mark.server.ts'), /eventHubPartActive\(admin, eventId, 'logo_qr'\)/);
  assert.doesNotMatch(page, /camera_look|cameraLook|style_preferences/, 'the camera page still reads a look');
});

const CAMERA_FILES = [
  'app/papic/guest/_components/papic-guest-capture.tsx',
  'app/papic/guest/_components/guest-camera-tools.tsx',
  'app/papic/guest/_components/tag-scanner-overlay.tsx',
  'app/papic/guest/_components/my-shots-sheet.tsx',
  // (app/papic/_components/camera-controls.tsx deleted 2026-11-22 — only the retired seat screen drew it: one camera)
  'lib/use-papic-camera.ts',
];

test('7 · the flash lives in settings, and only where the camera can light (approved 2026-12-05)', async () => {
  // The 24 Oct "ok on no flash" is superseded by the 5 Dec approval: Flash · Auto / On / Off in the camera's settings.
  // It is never a control that does nothing: the row draws only where the rear camera reports a torch.
  const src = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.match(src, /setTorchOk\(ready && facing !== 'user' && caps\.torch === true\)/);
  assert.match(src, /flash=\{torchOk \? flash : null\}/);
  const sheet = read('app/papic/guest/_components/camera-settings-sheet.tsx');
  assert.match(sheet, /\{flash \? \(\s*<div className="pc-srow" data-camera-flash="">/);
  for (const rel of CAMERA_FILES.filter((f) => !f.endsWith('papic-guest-capture.tsx'))) {
    assert.doesNotMatch(read(rel), /[Tt]orch|fillLightMode/, `${rel} drives a torch`);
  }
  for (const dress of [null, { pro: true, tint: '#7A1F2B', logo: LOGO }]) {
    const html = await camera(dress);
    assert.doesNotMatch(html, /data-camera-flash/, 'a server-rendered camera drew a flash it cannot know it has');
  }
});

test('8 · the camera’s pieces are where the approved prototype draws them (2026-12-05)', async () => {
  const src = read('app/papic/guest/_components/papic-guest-capture.tsx');
  // .5 / 1 / 2× come from the one rule (lib/papic-camera-steps.ts), on the bottom edge of the picture.
  assert.match(src, /<GuestZoomPills steps=\{zoomSteps\(lensOptions, facing\)\}/);
  assert.match(read('app/papic/guest/_components/guest-camera-tools.tsx'), /className="pc-lens"/);
  // Under the picture, two rows: PHOTO · SNIPPET, then thumbnail · shutter · flip. The tag chip rises from the thumbnail.
  const modes = src.indexOf('<ModeStrip ');
  const tag = src.indexOf('className="pc-tagchip"');
  const thumb = src.indexOf('data-camera-thumb=""');
  const shutter = src.indexOf('onPointerDown={tagging ? undefined : onShutterDown}');
  const flip = src.indexOf('aria-label="Flip the camera"');
  assert.ok(modes > 0 && tag > modes && thumb > tag && shutter > thumb && flip > shutter, 'the rows under the picture are out of order');
  assert.match(src, /\(\['photo', 'snippet'\] as const\)\.map/);
  assert.match(src, /if \(pressMode === 'snippet'\) \{[\s\S]{0,400}stopOnUpRef\.current = true;/);
  // Tap-to-focus only where the camera reports it can; a double tap flips.
  assert.match(src, /if \(!canFocus \|\| !ready/);
  assert.match(src, /if \(!tagging && !exhausted\) flipCamera\(\);/);
  // The upload state is on the thumbnail and the line under it (the top status chip is gone).
  assert.doesNotMatch(src, /<PapicUploadChip\b/);
  assert.match(src, /<ThumbUploadMarks \/>/);
  assert.match(src, /<UploadLine note=\{justSaved \? 'Saved on phone' : null\}/);
  // Grid and Featuring your shots live in settings; the grid is remembered on the device.
  assert.match(src, /<CameraSettingsSheet\b[\s\S]{0,200}grid=\{grid\}\s*onGrid=\{toggleGrid\}/);
  assert.match(src, /feature=\{seat \? null : \{ hosts: hostsName, share: sharePublicly,/);
  assert.match(src, /localStorage\.setItem\(PAPIC_GRID_STORAGE_KEY/, 'the grid is not remembered on the device');
  const sheet = read('app/papic/guest/_components/camera-settings-sheet.tsx');
  assert.match(sheet, /<FeaturingControls\s+hosts=\{feature\.hosts\}/);
  assert.match(read('app/papic/guest/_components/share-ask.tsx'), /\{share \? `\$\{openingASentence\(hosts\)\} can feature them` : 'Private'\}/);
});

test('9 · My shots opens IN PLACE — a sheet over the camera, never a new page', async () => {
  const html = await camera(null);
  const thumb = /<[a-z]+\b[^>]*data-camera-thumb=""[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(thumb, /^<button\b/, 'the thumbnail is not a button');
  assert.doesNotMatch(thumb, /href=/, 'the thumbnail navigates');
  assert.match(html, /role="dialog"[^>]*aria-label="My shots"|aria-label="My shots"[^>]*role="dialog"/, 'the sheet is not mounted with the camera');
  const sheet = read('app/papic/guest/_components/my-shots-sheet.tsx');
  assert.doesNotMatch(sheet, /next\/link|next\/navigation|router\.|location\.|href=|<a\b/, 'the sheet navigates');
  const src = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.match(src, /data-camera-thumb=""\s*onClick=\{\(\) => \(thumbLongRef\.current \? \(thumbLongRef\.current = false\) : setShotsOpen\(true\)\)\}/);
  assert.doesNotMatch(src, /cameraExitHref\([^)]*'gallery'\)/, 'the thumbnail still leaves for the gallery');
});
