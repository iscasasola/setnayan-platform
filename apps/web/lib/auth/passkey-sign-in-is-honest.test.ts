/**
 * passkey-sign-in-is-honest.test.ts — Face ID sign-in says what happened, in its own words (plan #8879 § 5.3).
 *
 * A cancelled sheet, "already on this device", "enter your code first" and a failure each have their own line, and
 * none of them reads like success. The word follows the device. Nothing a person reads says "passkey", "WebAuthn"
 * or "biometric" (drawing, Words: "Quick sign-in" and the device's own name).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceCheckOf, passkeyLine, PASSKEY_WORDS as W, thisDevice, type DeviceCheck } from './passkey-words';

const CHECKS: DeviceCheck[] = ['Face ID', 'Touch ID', 'fingerprint', 'Windows Hello', 'Face ID or fingerprint'];

test('the word follows the device', () => {
  const ua = {
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  };
  assert.equal(deviceCheckOf(ua.iphone), 'Face ID');
  assert.equal(deviceCheckOf(ua.ipad, 5), 'Face ID or fingerprint', 'an iPad says Macintosh; its touch screen tells it apart');
  assert.equal(deviceCheckOf(ua.mac, 0), 'Touch ID');
  assert.equal(deviceCheckOf(ua.android), 'fingerprint');
  assert.equal(deviceCheckOf(ua.windows), 'Windows Hello');
  assert.equal(deviceCheckOf(ua.linux), 'Face ID or fingerprint');
  assert.equal(deviceCheckOf(null), 'Face ID or fingerprint');
  assert.equal(thisDevice('Face ID'), 'this phone');
  assert.equal(thisDevice('Windows Hello'), 'this device');
});

test('each outcome has its own words, and none reads like success', () => {
  for (const c of CHECKS) {
    const lines = [W.cancelled(c), W.failed, W.exists, W.addFailed(c), W.addCancelled(c), W.removeFailed, W.listCouldntRead];
    assert.equal(new Set(lines).size, lines.length, `two outcomes share words for ${c}`);
    for (const l of lines) assert.doesNotMatch(l, /\b(signed in|is on|done|success)\b/i, `"${l}" reads like success`);
    assert.match(W.signInWith(c), new RegExp(c));
    assert.match(W.insteadLabel(c), new RegExp(c));
  }
  assert.notEqual(W.confirmAddLead, W.confirmRemoveLead);
});

test('nothing a person reads says passkey, WebAuthn or biometric', () => {
  const said: string[] = [];
  for (const v of Object.values(W)) {
    if (typeof v === 'string') said.push(v);
    else for (const c of CHECKS) said.push((v as (c: DeviceCheck) => string)(c));
  }
  for (const s of said) assert.doesNotMatch(s, /passkey|webauthn|biometric|2fa|mfa/i, `"${s}"`);
});

test('the line under a quick sign-in: added, then last used; a day it cannot read is left out', () => {
  const day = (iso: string) => (iso.startsWith('2026-12-02') ? '2 Dec' : iso.startsWith('2026-12-05') ? '5 Dec' : null);
  assert.equal(passkeyLine('2026-12-02T03:00:00Z', '2026-12-05T03:00:00Z', day), 'Added 2 Dec · last used 5 Dec');
  assert.equal(passkeyLine('2026-12-02T03:00:00Z', null, day), 'Added 2 Dec');
  assert.equal(passkeyLine('bad', 'bad', day), '');
});
