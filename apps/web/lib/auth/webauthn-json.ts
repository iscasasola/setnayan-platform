/**
 * 🔑 WEBAUTHN, JSON IN AND JSON OUT — the pure half of Face ID sign-in (plan #8879 § 5.3).
 *
 * The auth server sends the passkey ceremony's options as JSON (base64url strings where the browser wants bytes), and
 * wants the browser's answer back as JSON. This file is only that conversion, so it runs in the unit tests and holds
 * no Supabase call (those live in `lib/auth/passkey.ts`, the one file allowed to touch the experimental passkey API).
 *
 * WHY OUR OWN AND NOT supabase-js's `registerPasskey()`: that one asks the browser with the server's own choices
 * (`userVerification: "preferred"`, any authenticator). Plan § 5.3: on our own buttons Face ID or the fingerprint is
 * ALWAYS checked, and the passkey lives on this phone or computer. `forThisDevice` / `withFaceCheck` say so here.
 */

/** base64url (with or without padding, or plain base64) → bytes. */
export function fromBase64Url(text: string): ArrayBuffer {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** bytes → base64url without padding (what the auth server's WebAuthn library reads). */
export function toBase64Url(bytes: ArrayBuffer | ArrayBufferView): string {
  const view =
    bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let bin = '';
  for (let i = 0; i < view.length; i++) bin += String.fromCharCode(view[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

type DescriptorJSON = { id: string; type?: string; transports?: string[] };

export type CreationOptionsJSON = {
  challenge: string;
  user: { id: string; name: string; displayName: string };
  rp: { id?: string; name: string };
  pubKeyCredParams: Array<{ type: string; alg: number }>;
  timeout?: number;
  excludeCredentials?: DescriptorJSON[];
  authenticatorSelection?: Record<string, unknown>;
  attestation?: string;
  extensions?: Record<string, unknown>;
  hints?: string[];
};

export type RequestOptionsJSON = {
  challenge: string;
  timeout?: number;
  rpId?: string;
  allowCredentials?: DescriptorJSON[];
  userVerification?: string;
  extensions?: Record<string, unknown>;
  hints?: string[];
};

function descriptors(list: DescriptorJSON[] | undefined): PublicKeyCredentialDescriptor[] | undefined {
  if (!list || list.length === 0) return undefined;
  return list.map((d) => ({
    id: fromBase64Url(d.id),
    type: 'public-key' as const,
    ...(d.transports ? { transports: d.transports as AuthenticatorTransport[] } : {}),
  }));
}

/**
 * The server's creation options → what `navigator.credentials.create()` takes, with OUR choices on top:
 *   · the passkey lives on THIS device (`platform`): the row says "Face ID on this phone", not a USB key;
 *   · Face ID / the fingerprint is REQUIRED (`userVerification: "required"`), never "preferred";
 *   · it is a discoverable passkey (`residentKey: "required"`), so sign-in needs no email typed first.
 * `hints` from the server is dropped: a security-key hint would steer the browser away from this device.
 */
export function forThisDevice(json: CreationOptionsJSON): PublicKeyCredentialCreationOptions {
  const { challenge, user, rp, pubKeyCredParams, timeout, excludeCredentials, authenticatorSelection, attestation, extensions } =
    json;
  const options: PublicKeyCredentialCreationOptions = {
    challenge: fromBase64Url(challenge),
    user: { ...user, id: fromBase64Url(user.id) },
    rp,
    pubKeyCredParams: pubKeyCredParams.map((p) => ({ type: 'public-key' as const, alg: p.alg })),
    authenticatorSelection: {
      ...(authenticatorSelection as AuthenticatorSelectionCriteria | undefined),
      authenticatorAttachment: 'platform',
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'required',
    },
  };
  if (typeof timeout === 'number') options.timeout = timeout;
  if (attestation) options.attestation = attestation as AttestationConveyancePreference;
  if (extensions) options.extensions = extensions as AuthenticationExtensionsClientInputs;
  const exclude = descriptors(excludeCredentials);
  if (exclude) options.excludeCredentials = exclude;
  return options;
}

/** The server's request options → what `navigator.credentials.get()` takes, with Face ID / the fingerprint required. */
export function withFaceCheck(json: RequestOptionsJSON): PublicKeyCredentialRequestOptions {
  const options: PublicKeyCredentialRequestOptions = {
    challenge: fromBase64Url(json.challenge),
    userVerification: 'required',
  };
  if (typeof json.timeout === 'number') options.timeout = json.timeout;
  if (json.rpId) options.rpId = json.rpId;
  if (json.extensions) options.extensions = json.extensions as AuthenticationExtensionsClientInputs;
  const allow = descriptors(json.allowCredentials);
  if (allow) options.allowCredentials = allow;
  return options;
}

/** The parts of a browser credential this file reads (a `PublicKeyCredential`; a stand-in in the tests). */
export type BrowserCredential = {
  id: string;
  rawId: ArrayBuffer;
  type: string;
  authenticatorAttachment?: string | null;
  getClientExtensionResults?: () => unknown;
  response: {
    clientDataJSON: ArrayBuffer;
    attestationObject?: ArrayBuffer;
    getTransports?: () => string[];
    authenticatorData?: ArrayBuffer;
    signature?: ArrayBuffer;
    userHandle?: ArrayBuffer | null;
  };
};

function extensionResults(c: BrowserCredential): unknown {
  return typeof c.getClientExtensionResults === 'function' ? c.getClientExtensionResults() : {};
}

/** The JSON the auth server reads for a new passkey (W3C `RegistrationResponseJSON`). Null when it is not one. */
export function registrationJSON(c: BrowserCredential): Record<string, unknown> | null {
  const r = c.response;
  if (!r.attestationObject) return null;
  return {
    id: c.id,
    rawId: toBase64Url(c.rawId),
    type: c.type,
    response: {
      clientDataJSON: toBase64Url(r.clientDataJSON),
      attestationObject: toBase64Url(r.attestationObject),
      transports: typeof r.getTransports === 'function' ? r.getTransports() : [],
    },
    ...(c.authenticatorAttachment ? { authenticatorAttachment: c.authenticatorAttachment } : {}),
    clientExtensionResults: extensionResults(c),
  };
}

/** The JSON the auth server reads for a sign-in (W3C `AuthenticationResponseJSON`). Null when it is not one. */
export function assertionJSON(c: BrowserCredential): Record<string, unknown> | null {
  const r = c.response;
  if (!r.authenticatorData || !r.signature) return null;
  return {
    id: c.id,
    rawId: toBase64Url(c.rawId),
    type: c.type,
    response: {
      clientDataJSON: toBase64Url(r.clientDataJSON),
      authenticatorData: toBase64Url(r.authenticatorData),
      signature: toBase64Url(r.signature),
      ...(r.userHandle ? { userHandle: toBase64Url(r.userHandle) } : {}),
    },
    ...(c.authenticatorAttachment ? { authenticatorAttachment: c.authenticatorAttachment } : {}),
    clientExtensionResults: extensionResults(c),
  };
}

/**
 * What a browser refusal means for the person. `NotAllowedError` is the browser's one word for "cancelled", "timed
 * out" and "no passkey here" (it does not say which, on purpose); `InvalidStateError` on create means this device
 * already holds a passkey for this account. Anything else is a failure.
 */
export function browserRefusal(error: unknown): 'cancelled' | 'exists' | 'failed' {
  const name = typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined;
  if (name === 'NotAllowedError' || name === 'AbortError') return 'cancelled';
  if (name === 'InvalidStateError') return 'exists';
  return 'failed';
}
