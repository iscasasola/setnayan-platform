/**
 * apns-request.ts — WHAT ONE APNs REQUEST SAYS, AND THE TOKEN THAT SIGNS IT.
 *
 * The pure half of `lib/apns.ts` (owner 2026-10-31: replies reach the phone, and
 * inside the iPhone app Web Push cannot — so the app gets real APNs). Kept free of
 * `server-only` and of the network so `lib/apns-request.test.ts` runs every rule:
 *
 *   · the body is the template's `PushMessage` and nothing else — `aps.alert`
 *     title/body, the badge, a sound, and the `url` a tap opens;
 *   · `apns-collapse-id` is the template's collapse key (≤64 bytes, hashed down
 *     when longer) — so a new RSVP notice REPLACES the last one on the lock
 *     screen, the same rule as the Web Push `tag`;
 *   · `apns-priority` reads the message's level (lib/push-levels.ts);
 *   · the provider token is an ES256 JWT (`kid` = APNS_KEY_ID, `iss` =
 *     APNS_TEAM_ID) signed with the .p8 key — read from the environment by the
 *     caller, never logged, never returned.
 */
import { createHash, createPrivateKey, sign } from 'node:crypto';
import type { PushMessage } from './push-message';

export const APNS_HOST = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
} as const;

export type ApnsEnv = keyof typeof APNS_HOST;

export type ApnsConfig = {
  keyP8: string;
  keyId: string;
  teamId: string;
  bundleId: string;
  env: ApnsEnv;
};

/** The one line logged when APNS_KEY_P8 is present but no paste shape yields a key. Never carries the key. */
export const APNS_KEY_UNREADABLE_LINE = '[apns] APNS_KEY_P8 is set but is not a readable .p8 key';

const WRAPPING_QUOTES = /^(["'`])([\s\S]*)\1$/;
const PEM_BLOCK = /-----BEGIN ([A-Z ]+?)-----([\s\S]*?)-----END \1-----/;
const BASE64_ONLY = /^[A-Za-z0-9+/]+={0,2}$/;

function pemFrom(label: string, body: string): string {
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

/** A PEM that node can read as an EC private key, re-exported as PKCS#8. null when it is not one. */
function readableEcPkcs8(pem: string): string | null {
  try {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType !== 'ec') return null;
    return key.export({ format: 'pem', type: 'pkcs8' }).toString();
  } catch {
    return null;
  }
}

/**
 * Every common way the Apple .p8 gets pasted into an env var, made into one valid
 * PKCS#8 PEM (Vercel runtime errors 30 Nov–7 Dec 2026: `DECODER routines::unsupported`
 * on every send — the stored value was not a PEM node could read). Accepts:
 * wrapping quotes · `\r\n` · literal `\n` · a one-line PEM whose newlines became
 * spaces · the base64 body alone (no BEGIN/END) · the whole .p8 file base64-encoded.
 * null when none of those yields an EC private key. Never logs, never throws.
 */
export function normalizeApnsKeyP8(raw: string | undefined, depth = 0): string | null {
  if (!raw) return null;
  let s = raw.trim();
  for (let m = WRAPPING_QUOTES.exec(s); m; m = WRAPPING_QUOTES.exec(s)) s = m[2]!.trim();
  s = s.replace(/\\r\\n|\\n|\\r/g, '\n').replace(/\r\n?/g, '\n').trim();
  if (!s) return null;

  const block = PEM_BLOCK.exec(s);
  if (block) {
    const body = block[2]!.replace(/\s+/g, '');
    return BASE64_ONLY.test(body) ? readableEcPkcs8(pemFrom(block[1]!.trim(), body)) : null;
  }

  const compact = s.replace(/\s+/g, '');
  if (!BASE64_ONLY.test(compact)) return null;
  const decoded = Buffer.from(compact, 'base64');
  // The whole .p8 file, base64-encoded: its text holds the BEGIN line.
  const asText = decoded.toString('utf8');
  if (depth === 0 && asText.includes('-----BEGIN ')) return normalizeApnsKeyP8(asText, depth + 1);
  // The base64 body alone: Apple's .p8 is PKCS#8; an older SEC1 export is accepted too.
  return readableEcPkcs8(pemFrom('PRIVATE KEY', compact)) ?? readableEcPkcs8(pemFrom('EC PRIVATE KEY', compact));
}

/**
 * Reads the five server env vars. null (the channel is a quiet no-op) when any is
 * missing — or when APNS_KEY_P8 is set but no paste shape yields a readable key; then
 * `onUnreadableKey` gets the one `APNS_KEY_UNREADABLE_LINE` (never the key).
 */
export function apnsConfigFrom(
  env: Record<string, string | undefined>,
  onUnreadableKey?: (line: string) => void,
): ApnsConfig | null {
  const keyP8 = env.APNS_KEY_P8?.trim();
  const keyId = env.APNS_KEY_ID?.trim();
  const teamId = env.APNS_TEAM_ID?.trim();
  const bundleId = env.APNS_BUNDLE_ID?.trim();
  const rawEnv = env.APNS_ENV?.trim().toLowerCase();
  if (!keyP8 || !keyId || !teamId || !bundleId) return null;
  const pkcs8 = normalizeApnsKeyP8(keyP8);
  if (!pkcs8) {
    onUnreadableKey?.(APNS_KEY_UNREADABLE_LINE);
    return null;
  }
  const apnsEnv: ApnsEnv = rawEnv === 'sandbox' ? 'sandbox' : 'production';
  return { keyP8: pkcs8, keyId, teamId, bundleId, env: apnsEnv };
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/** The ES256 provider token. Apple accepts one for up to an hour; the caller reuses it ~50 minutes. */
export function apnsJwt(cfg: Pick<ApnsConfig, 'keyP8' | 'keyId' | 'teamId'>, nowSec: number): string {
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: cfg.keyId }));
  const claims = b64url(JSON.stringify({ iss: cfg.teamId, iat: nowSec }));
  const input = `${header}.${claims}`;
  const key = createPrivateKey(cfg.keyP8);
  const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
  return `${input}.${b64url(signature)}`;
}

/** `apns-collapse-id` may be at most 64 bytes. A longer key keeps its kind and becomes a hash. */
export function apnsCollapseId(collapseKey: string): string {
  if (Buffer.byteLength(collapseKey, 'utf8') <= 64) return collapseKey;
  const kind = (collapseKey.split(':')[0] ?? 'n').slice(0, 16);
  return `${kind}:${createHash('sha256').update(collapseKey).digest('hex').slice(0, 40)}`;
}

/** A device token is hex (64 today; Apple says it may grow). Anything else is refused before saving. */
export function isApnsDeviceToken(token: unknown): token is string {
  return typeof token === 'string' && /^[0-9a-f]{64,200}$/i.test(token);
}

/** Headers + JSON body for POST /3/device/<token>. */
export function apnsRequest(
  message: PushMessage,
  cfg: Pick<ApnsConfig, 'bundleId'>,
  jwt: string,
): { headers: Record<string, string>; body: string } {
  const aps: Record<string, unknown> = {
    alert: { title: message.title, body: message.body },
    sound: 'default',
  };
  if (message.badge !== null) aps.badge = message.badge;
  return {
    headers: {
      authorization: `bearer ${jwt}`,
      'apns-topic': cfg.bundleId,
      'apns-push-type': 'alert',
      // 10 = deliver now; 5 = the Low evening summary, sent when it suits the phone.
      'apns-priority': message.level === 'low' ? '5' : '10',
      'apns-collapse-id': apnsCollapseId(message.collapseKey),
    },
    body: JSON.stringify({ aps, url: message.url }),
  };
}

/** Apple's answers that mean "this token is dead — stop sending to it". */
export function apnsTokenIsGone(status: number, reason: string | null): boolean {
  return status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' || reason === 'DeviceTokenNotForTopic';
}
