/**
 * webauthn-json.test.ts — the passkey ceremony's JSON in and out (plan #8879 § 5.3).
 *
 * Holds the two choices that are ours and not the server's: a new passkey lives on THIS device with Face ID / the
 * fingerprint REQUIRED, and a sign-in requires the check too. And that the bytes survive the trip both ways.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertionJSON,
  browserRefusal,
  forThisDevice,
  fromBase64Url,
  registrationJSON,
  toBase64Url,
  withFaceCheck,
  type BrowserCredential,
} from './webauthn-json';

const bytes = (...n: number[]) => new Uint8Array(n).buffer;
const same = (a: ArrayBuffer | ArrayBufferView | BufferSource | undefined, b: ArrayBuffer) => {
  assert.ok(a, 'missing bytes');
  const x = a instanceof ArrayBuffer ? new Uint8Array(a) : new Uint8Array((a as ArrayBufferView).buffer);
  assert.deepEqual([...x], [...new Uint8Array(b)]);
};

test('base64url round-trips every byte, with and without padding', () => {
  const all = new Uint8Array(256).map((_, i) => i);
  const text = toBase64Url(all);
  assert.doesNotMatch(text, /[+/=]/, 'base64url: no +, / or padding');
  same(fromBase64Url(text), all.buffer);
  same(fromBase64Url('AQID'), bytes(1, 2, 3));
  same(fromBase64Url('AQI='), bytes(1, 2));
  same(fromBase64Url('AQI'), bytes(1, 2));
  assert.equal(toBase64Url(new Uint8Array([251, 255])), '-_8');
});

test('a new passkey: this device, Face ID / fingerprint REQUIRED, discoverable; the server hints dropped', () => {
  const o = forThisDevice({
    challenge: toBase64Url(bytes(9, 8, 7)),
    user: { id: toBase64Url(bytes(1, 1)), name: 'bea@example.com', displayName: 'Bea' },
    rp: { id: 'www.setnayan.com', name: 'Setnayan' },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 },
    ],
    timeout: 60000,
    excludeCredentials: [{ id: toBase64Url(bytes(5)), type: 'public-key', transports: ['internal'] }],
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
    attestation: 'none',
    hints: ['security-key'],
  });
  same(o.challenge, bytes(9, 8, 7));
  same(o.user.id, bytes(1, 1));
  assert.equal(o.user.name, 'bea@example.com');
  assert.equal(o.rp.id, 'www.setnayan.com');
  assert.deepEqual(o.authenticatorSelection, {
    residentKey: 'required',
    userVerification: 'required',
    authenticatorAttachment: 'platform',
    requireResidentKey: true,
  });
  assert.equal(o.attestation, 'none');
  assert.equal(o.timeout, 60000);
  assert.equal(o.excludeCredentials?.length, 1);
  same(o.excludeCredentials![0]!.id, bytes(5));
  assert.ok(!('hints' in o), 'a security-key hint would steer the browser away from this device');
});

test('a sign-in requires Face ID / the fingerprint, whatever the server asked', () => {
  const o = withFaceCheck({ challenge: toBase64Url(bytes(4, 4)), rpId: 'www.setnayan.com', userVerification: 'preferred', timeout: 30000 });
  same(o.challenge, bytes(4, 4));
  assert.equal(o.userVerification, 'required');
  assert.equal(o.rpId, 'www.setnayan.com');
  assert.equal(o.allowCredentials, undefined, 'no list: the phone offers its own passkeys for Setnayan');
  const listed = withFaceCheck({ challenge: 'AA', allowCredentials: [{ id: toBase64Url(bytes(3)) }] });
  same(listed.allowCredentials![0]!.id, bytes(3));
  assert.equal(listed.allowCredentials![0]!.type, 'public-key');
});

const made: BrowserCredential = {
  id: 'cred-1',
  rawId: bytes(1, 2),
  type: 'public-key',
  authenticatorAttachment: 'platform',
  getClientExtensionResults: () => ({ credProps: { rk: true } }),
  response: { clientDataJSON: bytes(7), attestationObject: bytes(8), getTransports: () => ['internal', 'hybrid'] },
};

test('the browser answer goes back as the JSON the server reads (registration)', () => {
  assert.deepEqual(registrationJSON(made), {
    id: 'cred-1',
    rawId: toBase64Url(bytes(1, 2)),
    type: 'public-key',
    response: { clientDataJSON: toBase64Url(bytes(7)), attestationObject: toBase64Url(bytes(8)), transports: ['internal', 'hybrid'] },
    authenticatorAttachment: 'platform',
    clientExtensionResults: { credProps: { rk: true } },
  });
  assert.equal(assertionJSON(made), null, 'a registration is never sent as a sign-in');
});

test('the browser answer goes back as the JSON the server reads (sign-in)', () => {
  const got: BrowserCredential = {
    id: 'cred-1',
    rawId: bytes(1, 2),
    type: 'public-key',
    response: { clientDataJSON: bytes(7), authenticatorData: bytes(6), signature: bytes(5), userHandle: bytes(4) },
  };
  assert.deepEqual(assertionJSON(got), {
    id: 'cred-1',
    rawId: toBase64Url(bytes(1, 2)),
    type: 'public-key',
    response: {
      clientDataJSON: toBase64Url(bytes(7)),
      authenticatorData: toBase64Url(bytes(6)),
      signature: toBase64Url(bytes(5)),
      userHandle: toBase64Url(bytes(4)),
    },
    clientExtensionResults: {},
  });
  assert.equal(registrationJSON(got), null, 'a sign-in is never sent as a registration');
});

test('a browser refusal: cancelled, already on this device, or a failure — never a pass', () => {
  assert.equal(browserRefusal({ name: 'NotAllowedError' }), 'cancelled');
  assert.equal(browserRefusal({ name: 'AbortError' }), 'cancelled');
  assert.equal(browserRefusal({ name: 'InvalidStateError' }), 'exists');
  assert.equal(browserRefusal({ name: 'SecurityError' }), 'failed');
  assert.equal(browserRefusal(new Error('x')), 'failed');
  assert.equal(browserRefusal(null), 'failed');
});
