#!/usr/bin/env node
/**
 * Make the Sign in with Apple CLIENT SECRET that Supabase asks for (Authentication › Sign In / Providers › Apple ›
 * "Secret Key (for OAuth)"). Apple's secret is a short JWT signed with your Sign in with Apple key (.p8), and Apple lets
 * it live AT MOST 6 MONTHS. When it runs out, web "Continue with Apple" stops working while the iPhone app's own sheet
 * keeps working (13 Dec 2026). Since then `.github/workflows/apple-secret-renew.yml` renews it every month by itself
 * (scripts/apple-secret-renew.mjs); this file is the one minter both use. Nothing here sends anything anywhere.
 *
 * By hand (on your computer; the key never leaves it):
 *
 *   node scripts/apple-client-secret.mjs --p8 ~/Downloads/AuthKey_327N5SP3F7.p8 \
 *     --team-id P95JPDWWB3 --key-id 327N5SP3F7 --client-id com.setnayan.web
 *
 *   --p8         the .p8 file from Apple Developer › Certificates, IDs & Profiles › Keys (Sign in with Apple enabled)
 *   --team-id    your Team ID (top right of the Apple Developer page, 10 characters)
 *   --key-id     that key's Key ID (10 characters; also in the .p8 file name)
 *   --client-id  the SERVICES ID used for web sign-in (Identifiers › Services IDs), not the app's bundle ID
 *   --days       how long it lasts, 1–180 (default 180, Apple's limit)
 *
 * It prints the secret and the date it runs out. Never commit the .p8 or the printed secret.
 */
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const APPLE_AUDIENCE = 'https://appleid.apple.com';
export const APPLE_MAX_DAYS = 180;

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/**
 * The secret: an ES256 JWT. Header {alg, kid, typ}; payload {iss: team, iat, exp, aud: Apple, sub: Services ID}.
 * `privateKeyPem` is the .p8's text. Returns the JWT and when it runs out (seconds since 1970).
 */
export function mintAppleClientSecret({ privateKeyPem, teamId, keyId, clientId, days = APPLE_MAX_DAYS, nowSeconds }) {
  for (const [name, v] of Object.entries({ privateKeyPem, teamId, keyId, clientId })) {
    if (typeof v !== 'string' || v.trim() === '') throw new Error(`Missing ${name}.`);
  }
  const life = Math.min(APPLE_MAX_DAYS, Math.max(1, Number(days) || APPLE_MAX_DAYS));
  const iat = nowSeconds ?? Math.floor(Date.now() / 1000);
  const exp = iat + life * 24 * 60 * 60;
  const header = { alg: 'ES256', kid: keyId.trim(), typ: 'JWT' };
  const payload = { iss: teamId.trim(), iat, exp, aud: APPLE_AUDIENCE, sub: clientId.trim() };
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  // GitHub stores a multi-line secret as typed; a key pasted with literal "\n" is read as the real thing.
  const pem = privateKeyPem.includes('\\n') && !privateKeyPem.includes('\n') ? privateKeyPem.replace(/\\n/g, '\n') : privateKeyPem;
  const key = createPrivateKey(pem);
  // ES256: the raw r||s signature (ieee-p1363), as JWT expects, not DER.
  const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
  return { jwt: `${input}.${b64url(signature)}`, exp };
}

function cli() {
  const args = Object.fromEntries(
    process.argv.slice(2).reduce((pairs, a, i, all) => (a.startsWith('--') ? [...pairs, [a.slice(2), all[i + 1]]] : pairs), []),
  );
  const missing = ['p8', 'team-id', 'key-id', 'client-id'].filter((k) => !args[k]);
  if (missing.length) {
    console.error(`Missing: ${missing.map((k) => `--${k}`).join(', ')}. See the top of this file for what each one is.`);
    process.exit(1);
  }
  let privateKeyPem;
  try {
    privateKeyPem = readFileSync(args.p8, 'utf8');
  } catch (e) {
    console.error(`Could not read the .p8 key at ${args.p8}: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
  const { jwt, exp } = mintAppleClientSecret({
    privateKeyPem,
    teamId: args['team-id'],
    keyId: args['key-id'],
    clientId: args['client-id'],
    days: args.days,
  });
  console.log(jwt);
  console.error(
    `\nRuns out: ${new Date(exp * 1000).toISOString().slice(0, 10)}. Paste it into Supabase › Authentication › Sign In / Providers › Apple › Secret Key, then Save.`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) cli();
