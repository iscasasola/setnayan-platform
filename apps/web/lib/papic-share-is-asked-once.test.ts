/**
 * 🔒 FEATURING YOUR SHOTS — ASKED ONCE (owner 5 Dec 2026, approved prototype
 * `papic_share_permission_first_2026-12-05_fable.html`).
 *
 * Held here, from source:
 *   1 · the answer is SAVED per guest per event (an append-only consent record), server-only — no API grant;
 *   2 · the camera reads it with the page, before it mounts, on both mounts (/papic/guest and the hub's inline camera);
 *   3 · ⚖ AMENDED 13 Dec 2026 (owner, "so many steps before we can access the camera"): no question in front of the
 *       camera — a first-time guest sets it with the switch on the one terms card (off = private), saved with the
 *       same writer as the terms press; never answered → private, and the camera opens;
 *   4 · it is changed in the camera's settings, never on a seat camera; the old per-open tickbox is gone;
 *   5 · turning it off takes down the guest's featured shots at once; turning it on touches no earlier shot;
 *   6 · the write is pinned to the cookie session's guest, never an id from the client;
 *   7 · a shot is featurable only when the saved answer is yes NOW (an offline queue replaying an old "yes" after a
 *       turn-off is not featured); the record is append-only and a removed guest answers nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readCaptureSource } from '@/lib/papic-upload/capture-route-source.test-helper';

const WEB = join(__dirname, '..');
const read = (rel: string) => readCaptureSource(WEB, rel);
const MIG_DIR = join(WEB, '..', '..', 'supabase', 'migrations');
const MIG = readFileSync(
  join(MIG_DIR, readdirSync(MIG_DIR).find((f) => f.endsWith('_papic_guest_share_asked_once.sql'))!),
  'utf8',
);

test('1 · one append-only record per guest per event, server-only', () => {
  assert.match(MIG, /CREATE TABLE IF NOT EXISTS public\.papic_guest_share_choices/);
  assert.match(MIG, /guest_id\s+UUID NOT NULL REFERENCES public\.guests\(guest_id\) ON DELETE CASCADE/);
  assert.match(MIG, /answered_by_user_id UUID REFERENCES auth\.users\(id\) ON DELETE SET NULL/);
  assert.match(MIG, /ALTER TABLE public\.papic_guest_share_choices ENABLE ROW LEVEL SECURITY;/);
  assert.match(MIG, /REVOKE ALL ON public\.papic_guest_share_choices FROM PUBLIC, anon, authenticated;/);
  assert.doesNotMatch(MIG, /CREATE POLICY[^;]*papic_guest_share_choices/, 'a policy opens the record to an API role');
  assert.match(MIG, /GRANT EXECUTE ON FUNCTION public\.papic_set_guest_share_choice\(UUID, BOOLEAN, TEXT, UUID\) TO service_role;/);
  assert.doesNotMatch(MIG, /GRANT EXECUTE[^;]*papic_set_guest_share_choice[^;]*(anon|authenticated)/);
});

test('5 · off takes down what is up; on touches no earlier shot', () => {
  const fn = MIG.slice(MIG.indexOf('CREATE OR REPLACE FUNCTION public.papic_set_guest_share_choice'));
  assert.match(fn, /IF NOT p_share THEN\s+UPDATE public\.papic_guest_captures SET consent_to_public = false\s+WHERE guest_id = p_guest_id/);
  assert.doesNotMatch(fn, /SET consent_to_public = true/, 'turning it on must not feature earlier shots');
  const route = read('app/api/papic/guest-share-choice/route.ts');
  assert.match(route, /if \(saved\.takenDown > 0\)[\s\S]{0,400}revalidatePath\(/, 'the event page is not refreshed after a take-down');
});

test('6 · the write is the session guest, never the client', () => {
  const route = read('app/api/papic/guest-share-choice/route.ts');
  assert.match(route, /const session = await readGuestSession\(\);/);
  assert.match(route, /guestId: session\.guest_id/);
  assert.doesNotMatch(route, /body\.guest/);
});

test('2 · the camera mount reads the saved answer with its batched read (the hub draws none)', () => {
  const page = read('app/papic/guest/page.tsx');
  assert.match(page, /readGuestShareChoice\(admin, session\.guest_id\),\s*\]\);/);
  assert.match(page, /shareChoice=\{shareChoice\}/);
  // ✂ The hub's loader builds no camera since #8907 review 1 — only the gate, so it asks no share choice.
  assert.doesNotMatch(read('app/[slug]/_lib/loaders.ts'), /readGuestShareChoice\(/, 'the hub asks the share choice again for a camera it does not draw');
  // ✂ the day template (owner-approved 8 Dec 2026, PLAN §6) took the hub's inline camera out — the Camera page is its one home.
  assert.equal(read('app/[slug]/_components/site-body.tsx').indexOf('<PapicGuestCapture'), -1, 'the hub mounts a camera again — it must pass shareChoice too');
  // A failed read is never an answer.
  assert.match(read('lib/papic-share-choice.ts'), /if \(error\) \{[\s\S]{0,200}return 'unread';/);
});

test('3 · no question before the camera: the terms card carries the switch, off by default; never answered → private', () => {
  const cam = read('app/papic/guest/_components/papic-guest-capture.tsx');
  // Never answered (or unread) is private — nothing waits on an answer.
  assert.match(cam, /const \[share, setShare\] = useState<boolean>\(shareChoice === true\);/);
  assert.match(cam, /const \[featureOn, setFeatureOn\] = useState<boolean>\(shareChoice === true\);/, 'the switch is not off by default');
  assert.match(cam, /enabled: accepted && !blocked && !enrolling,/);
  assert.doesNotMatch(cam, /ShareAskSheet|\basking\b/, 'the question in front of the camera is back');
  // The one press saves the switch with the existing writer, beside the terms.
  assert.match(
    cam,
    /fetch\('\/api\/papic\/accept-terms', \{ method: 'POST' \}\),\s*seat \? Promise\.resolve\(null\) : saveShareChoice\(featureOn, 'ask'\),/,
    'the terms press no longer saves the share switch',
  );
  // A "yes" that did not save is said; the shots are never quietly private.
  assert.match(cam, /if \(shared && !shared\.ok && featureOn\) \{\s*setAcceptError\(/);
  // The switch is the house switch, on the terms card, not on a seat.
  const card = cam.slice(cam.indexOf('data-camera-terms=""'), cam.indexOf('</CardFrame>', cam.indexOf('data-camera-terms=""')));
  assert.match(card, /\{seat \? null : \([\s\S]*role="switch"\s*aria-checked=\{featureOn\}[\s\S]*<SwitchTrack on=\{featureOn\} \/>/);
  assert.doesNotMatch(read('app/papic/guest/_components/share-ask.tsx'), /export function ShareAskSheet/, 'the share question sheet is back');
});

test('4 · changed in settings, not on a seat; the per-open tickbox is gone', () => {
  const cam = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.doesNotMatch(cam, /useState\(false\);\s*\/\/[^\n]*share|setSharePublicly/, 'the per-open tickbox is back');
  assert.match(cam, /feature=\{seat \? null : \{ hosts: eventName, share: sharePublicly,/);
  assert.match(cam, /sharePublicly: meta\.sharePublicly/, 'shots no longer carry the saved answer');
  const sheet = read('app/papic/guest/_components/camera-settings-sheet.tsx');
  assert.match(sheet, /<FeaturingControls\s[\s\S]{0,200}rows={settingsRows}/, "Featuring is not a row of the settings card");
});

test('7 · the saved answer caps every shot; the record is append-only; a removed guest answers nothing', () => {
  const route = read('app/api/papic/guest-capture/route.ts');
  assert.match(
    route,
    /const sharePublicly =\s*body\.share_publicly === true && \(await readGuestShareChoice\(admin, session\.guest_id\)\) === true;/,
    'the capture route trusts the phone\'s share flag again',
  );
  assert.match(MIG, /BEFORE UPDATE ON public\.papic_guest_share_choices/);
  assert.match(MIG, /RAISE EXCEPTION 'A share answer is a record/);
  assert.match(MIG, /WHERE g\.guest_id = p_guest_id AND g\.deleted_at IS NULL;/);
});
