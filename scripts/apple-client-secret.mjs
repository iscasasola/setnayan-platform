#!/usr/bin/env node
/**
 * Make the Sign in with Apple CLIENT SECRET that Supabase asks for (Authentication › Sign In / Providers › Apple ›
 * "Secret Key (for OAuth)"). Apple's secret is a short JWT signed with your Sign in with Apple key (.p8), and Apple lets
 * it live AT MOST 6 MONTHS. When it runs out, web "Continue with Apple" stops working while the iPhone app's own sheet
 * keeps working. Run this on YOUR computer; the key never leaves it, and nothing is sent anywhere.
 *
 *   node scripts/apple-client-secret.mjs \
 *     --p8 ~/Downloads/AuthKey_ABC123DEFG.p8 \
 *     --team-id ABCDE12345 \
 *     --key-id ABC123DEFG \
 *     --client-id com.setnayan.web
 *
 *   --p8         the .p8 file from Apple Developer › Certificates, IDs & Profiles › Keys (Sign in with Apple enabled)
 *   --team-id    your Team ID (top right of the Apple Developer page, 10 characters)
 *   --key-id     that key's Key ID (10 characters; also in the .p8 file name)
 *   --client-id  the SERVICES ID used for web sign-in (Identifiers › Services IDs), not the app's bundle ID
 *   --days       how long it lasts, 1–180 (default 180, Apple's limit)
 *
 * It prints the secret and the date it runs out. Paste the secret into Supabase, save, and put a reminder in your
 * calendar a week before that date. Never commit the .p8 or the printed secret.
 */
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, a, i, all) => (a.startsWith('--') ? [...pairs, [a.slice(2), all[i + 1]]] : pairs), []),
);
const need = ['p8', 'team-id', 'key-id', 'client-id'];
const missing = need.filter((k) => !args[k]);
if (missing.length) {
  console.error(`Missing: ${missing.map((k) => `--${k}`).join(', ')}. See the top of this file for what each one is.`);
  process.exit(1);
}
const days = Math.min(180, Math.max(1, Number(args.days ?? 180) || 180));

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const now = Math.floor(Date.now() / 1000);
const exp = now + days * 24 * 60 * 60;
const header = { alg: 'ES256', kid: args['key-id'], typ: 'JWT' };
const payload = { iss: args['team-id'], iat: now, exp, aud: 'https://appleid.apple.com', sub: args['client-id'] };
const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;

let key;
try {
  key = createPrivateKey(readFileSync(args.p8, 'utf8'));
} catch (e) {
  console.error(`Could not read the .p8 key at ${args.p8}: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
// ES256: the raw r||s signature (ieee-p1363), as JWT expects, not DER.
const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });

console.log(`${input}.${b64url(signature)}`);
console.error(`\nRuns out: ${new Date(exp * 1000).toISOString().slice(0, 10)} (${days} days). Paste it into Supabase › Authentication › Sign In / Providers › Apple › Secret Key, then Save.`);
