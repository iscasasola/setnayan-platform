## 2026-12-08 · fix(push): the iPhone app's APNs push reads the .p8 key in every common paste shape

Production sent no APNs push at all. Vercel runtime errors (30 Nov–7 Dec) showed `[apns] sendApns threw: error:1E08010C:DECODER routines::unsupported` on /dashboard, /[slug]/invite/reply and /: `createPrivateKey` could not read `APNS_KEY_P8`.

- **`normalizeApnsKeyP8`** (`lib/apns-request.ts`) turns the env value into one valid PKCS#8 PEM. It accepts wrapping quotes, `\r\n`, literal `\n`, a one-line PEM whose newlines became spaces, the base64 body alone with no BEGIN/END lines (re-wrapped at 64 characters), and the whole .p8 file base64-encoded. The result is checked once with `createPrivateKey` and must be an EC key.
- **An unreadable key switches the channel off:** `apnsConfigFrom` returns null, so `isApnsConfigured()` is false. `lib/apns.ts` reads the env once per instance and logs ONE line, `[apns] APNS_KEY_P8 is set but is not a readable .p8 key`, never the key. It no longer throws on every send.
- **Guard:** `lib/apns-request.test.ts` test 6 runs each paste shape on a key made in the test; each signs a JWT that verifies with the public key. Garbage (a truncated body, a non-key PEM, an RSA key, empty quotes) gives no config and the one line. Sabotage seen red: shape handling removed → "one line, newlines became spaces" fails.
- If, after this deploys, Vercel runtime errors still show the DECODER error or the new `[apns] APNS_KEY_P8 is set but is not a readable .p8 key` line, the env var holds the wrong file: re-download the key named by `APNS_KEY_ID` from Apple Developer › Keys and paste the whole .p8, BEGIN/END lines included, into Vercel `APNS_KEY_P8` (Production), then redeploy.
- No migration. No new server action. No UI.

SPEC IMPACT: None.
