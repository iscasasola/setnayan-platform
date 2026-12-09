/**
 * the-android-app-matches-the-iphone.test.ts — THE PLAY BUILD IS THE SAME APP AS THE APP STORE BUILD, MINUS ONLY WHAT
 * ANDROID CANNOT HONOUR (2026-12-01, Play-readiness).
 *
 *   1 · the mic: the web asks for audio (chat voice notes, calls). Capacitor can only prompt for a permission the
 *       manifest declares, so without RECORD_AUDIO every request was refused silently;
 *   2 · the launch colour: Warm Alabaster on iOS, so the same on Android — the WebView before first paint AND the
 *       Android 12+ system splash, which ignores android:background;
 *   4 · no location: the owner ruled the app declares none (DECISION_LOG 2026-10-19); the iOS Info.plist has no
 *       NSLocation* key, so the manifest has no location permission either — the Data safety form says "not collected".
 *   3 · Android never announces a capability it lacks: no store token (no Play Billing — the store shell then hides
 *       every paid digital feature, lib/store-shell.ts), no push token (no FCM), no rating token (no
 *       `requestReview`, lib/native-review.ts) and no background-send token (no Papic background sender yet — its
 *       WorkManager twin comes after the Play app is live; lib/papic-upload/native-send.ts). It DOES announce native
 *       sign-in, which SetnayanAuthPlugin.java carries.
 *
 * Sabotage: delete RECORD_AUDIO (1 red) · drop the android backgroundColor (2 red) · give Android an appendUserAgent
 * carrying the store token (3 red) · add `SetnayanBackgroundSend/1` to the shared user-agent (3 red) ·
 * re-add ACCESS_FINE_LOCATION (4 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const MOBILE = join(process.cwd(), '..', 'mobile');
const raw = (rel: string) => readFileSync(join(MOBILE, rel), 'utf8');
const MANIFEST = 'android/app/src/main/AndroidManifest.xml';

test('1 · the Android app may ask for the microphone, like the iPhone app', () => {
  assert.match(raw(MANIFEST), /<uses-permission android:name="android\.permission\.RECORD_AUDIO" \/>/);
  assert.match(raw('ios/App/App/Info.plist'), /NSMicrophoneUsageDescription/);
});

test('2 · Android launches on the same Warm Alabaster as iOS', () => {
  const cfg = raw('capacitor.config.ts');
  const ios = /ios:\s*\{[\s\S]*?backgroundColor:\s*'([^']+)'/.exec(cfg)?.[1];
  const android = /android:\s*\{[\s\S]*?backgroundColor:\s*'([^']+)'/.exec(cfg)?.[1];
  assert.ok(ios, 'iOS has no launch colour');
  assert.equal(android, ios, 'the Android web view paints a different colour before the page');
  assert.match(raw('android/app/src/main/res/values/styles.xml'), /windowSplashScreenBackground">@color\/splash_background</);
  assert.match(raw('android/app/src/main/res/values/colors.xml'), new RegExp(`splash_background">${ios}<`, 'i'));
});

test('3 · Android announces sign-in, never the store, push, rating or background-send tokens', () => {
  const cfg = raw('capacitor.config.ts');
  const androidBlock = /\n  android:\s*\{[\s\S]*?\n  \},/.exec(stripComments(cfg))?.[0] ?? '';
  assert.ok(!/appendUserAgent/.test(androidBlock), 'Android has its own user-agent — check it carries no store/push token');
  const global = /\n  appendUserAgent:\s*'([^']+)'/.exec(cfg)?.[1] ?? '';
  assert.match(global, /\bSetnayanSignIn\/1\b/);
  assert.ok(!/SetnayanIAP|SetnayanPush/.test(global), 'the shared user-agent claims a store or push the Android app lacks');
  assert.ok(!/SetnayanReview/.test(global), 'the shared user-agent claims Apple\'s rating sheet, which the Android app lacks');
  assert.ok(
    !/SetnayanBackgroundSend/.test(global),
    'the shared user-agent claims the Papic background sender, which the Android app lacks',
  );
  assert.match(raw('android/app/src/main/java/com/setnayan/app/MainActivity.java'), /registerPlugin\(SetnayanAuthPlugin\.class\)/);
});

test('4 · the Android app asks for no location, like the iPhone app', () => {
  const xml = raw(MANIFEST).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(!/android\.permission\.ACCESS_(FINE|COARSE|BACKGROUND)_LOCATION/.test(xml), 'Android asks for location');
  assert.ok(!/NSLocation/.test(raw('ios/App/App/Info.plist')), 'iOS now asks for location — revisit both stores');
});
